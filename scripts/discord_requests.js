#!/usr/bin/env node
/**
 * Leitor e Triador Incremental de Solicitações do Discord — Katalogo (Erros vs. Melhorias)
 *
 * Comandos:
 *   node scripts/discord_requests.js fetch [--all] [--limit=50] [--type=errors|improvements|all] [--json]
 *   node scripts/discord_requests.js ack --ids=id1,id2 [--status=approved|rejected|done|backlog]
 *   node scripts/discord_requests.js questions
 *   node scripts/discord_requests.js test
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_ENV_PATH = path.join(ROOT_DIR, '.env');
const DEFAULT_QUESTIONS_PATH = path.join(ROOT_DIR, 'data', 'request_triage_questions.json');
const DEFAULT_STATE_PATH = path.join(ROOT_DIR, 'docs', '.discord_requests_state.json');
const DISCORD_API_BASE = 'https://discord.com/api/v10';

function loadDotEnv(envPath = DEFAULT_ENV_PATH) {
  const parsed = {};
  if (!fs.existsSync(envPath)) return parsed;
  for (const rawLine of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  }
  return parsed;
}

function getEnvVar(key, envFromFile) {
  return String(process.env[key] !== undefined ? process.env[key] : envFromFile[key] || '').trim();
}

function loadTriageQuestions(questionsPath = DEFAULT_QUESTIONS_PATH) {
  if (!fs.existsSync(questionsPath)) {
    throw new Error(`SSOT de perguntas não encontrado: ${questionsPath}`);
  }
  const raw = JSON.parse(fs.readFileSync(questionsPath, 'utf-8'));
  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  return { version: raw.version || '1.0.0', questions };
}

function loadState(statePath = DEFAULT_STATE_PATH) {
  if (!fs.existsSync(statePath)) {
    return { version: 1, lastFetchedAt: null, processedIds: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(statePath, 'utf-8'));
  } catch {
    return { version: 1, lastFetchedAt: null, processedIds: {} };
  }
}

function saveState(state, statePath = DEFAULT_STATE_PATH) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf-8');
}

function parseArgs(argv) {
  const cmd = argv[0] || 'help';
  const flags = {};
  for (const arg of argv.slice(1)) {
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq > 0) flags[arg.slice(2, eq)] = arg.slice(eq + 1);
    else flags[arg.slice(2)] = true;
  }
  return { cmd, flags };
}

async function discordFetch(endpoint, token) {
  const res = await fetch(`${DISCORD_API_BASE}${endpoint}`, {
    headers: { Authorization: `Bot ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Discord API ${res.status} em ${endpoint}`);
  }
  return res.json();
}

async function run() {
  const { cmd, flags } = parseArgs(process.argv.slice(2));
  const env = loadDotEnv();
  const token = getEnvVar('DISCORD_BOT_TOKEN', env);
  const bugsChannelId = getEnvVar('DISCORD_BUGS_CHANNEL_ID', env);
  const suggestionsChannelId = getEnvVar('DISCORD_SUGGESTIONS_CHANNEL_ID', env);

  if (cmd === 'questions') {
    const cfg = loadTriageQuestions();
    console.log(`📋 Perguntas de Triagem (v${cfg.version}):`);
    cfg.questions.forEach((q, idx) => {
      console.log(`  ${q.number ?? idx + 1}. ${q.question || q.text || q.title || JSON.stringify(q)}`);
    });
    return;
  }

  if (cmd === 'test') {
    if (!token) {
      console.log('ℹ️ DISCORD_BOT_TOKEN não configurado no .env (modo offline ok).');
      return;
    }
    const me = await discordFetch('/users/@me', token);
    console.log(`✔ Bot conectado: ${me.username}`);
    return;
  }

  if (cmd === 'ack') {
    const ids = String(flags.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const status = String(flags.status || 'done');
    if (ids.length === 0) {
      console.error('Use: node scripts/discord_requests.js ack --ids=id1,id2 --status=approved');
      process.exit(1);
    }
    const state = loadState();
    const now = new Date().toISOString();
    for (const id of ids) {
      state.processedIds[id] = { status, updatedAt: now };
    }
    saveState(state);
    console.log(`✔ ${ids.length} solicitação(ões) marcada(s) como "${status}".`);
    return;
  }

  if (cmd === 'fetch') {
    if (!token) {
      console.log('ℹ️ Configure DISCORD_BOT_TOKEN, DISCORD_BUGS_CHANNEL_ID e DISCORD_SUGGESTIONS_CHANNEL_ID no .env para buscar do Discord.');
      return;
    }
    const limit = Math.min(100, Math.max(1, Number(flags.limit) || 50));
    const typeFilter = String(flags.type || 'all');
    const includeAll = Boolean(flags.all);
    const state = loadState();
    const results = [];

    const targets = [];
    if (bugsChannelId && (typeFilter === 'all' || typeFilter === 'errors')) {
      targets.push({ group: 'errors', channelId: bugsChannelId });
    }
    if (suggestionsChannelId && (typeFilter === 'all' || typeFilter === 'improvements')) {
      targets.push({ group: 'improvements', channelId: suggestionsChannelId });
    }

    for (const t of targets) {
      const msgs = await discordFetch(`/channels/${t.channelId}/messages?limit=${limit}`, token);
      for (const m of msgs) {
        if (!includeAll && state.processedIds[m.id]) continue;
        results.push({
          id: m.id,
          group: t.group,
          author: m.author?.username || 'usuario',
          content: m.content || (m.embeds?.[0]?.title ? `[Embed] ${m.embeds[0].title}` : ''),
          createdAt: m.timestamp,
        });
      }
    }

    state.lastFetchedAt = new Date().toISOString();
    saveState(state);

    if (flags.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log(`📥 ${results.length} nova(s) solicitação(ões) encontrada(s).`);
      for (const r of results) {
        console.log(`- [${r.group}] ${r.id} (${r.author}): ${r.content.slice(0, 120)}`);
      }
    }
    return;
  }

  console.log('Uso: node scripts/discord_requests.js <fetch|ack|questions|test>');
}

if (require.main === module) {
  run().catch((err) => {
    console.error('❌', err.message);
    process.exit(1);
  });
}
