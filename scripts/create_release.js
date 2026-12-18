#!/usr/bin/env node

/**
 * Script de Automação de Release com Isolamento de Ciclo (Katalogo — padrão OrdoCompanion).
 *
 * Funcionalidades:
 * 1. Sincroniza versão em package.json, app.json (incrementando versionCode de forma idempotente) e version.json.
 * 2. Extrai automaticamente a seção "🚀 Resumo..." de docs/ATUALIZACOES_PENDENTES.md (exclusiva do ciclo atual).
 * 3. Gera docs/RELEASE_NOTES.md contendo APENAS o que foi feito para esta versão e copia para o Clipboard.
 * 4. Arquiva os detalhes da versão lançada em docs/HISTORICO_RELEASES.md.
 * 5. Limpa/reseta automaticamente docs/ATUALIZACOES_PENDENTES.md para que a próxima versão comece do zero.
 * 6. Faz commit isolado, cria tag vX.Y.Z, envia para o GitHub e publica a Release automaticamente via REST API / gh CLI.
 *
 * Uso:
 *   npm run release [nova-versao] [descricao-curta-separada-por-ponto-e-virgula] [--open] [--no-push] [--no-publish] [--no-reset] [--allow-dirty]
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const { spawnSync } = require('child_process');

const REPO_OWNER = 'Lecrepus17';
const REPO_NAME = 'Katalogo';
const APP_DISPLAY_NAME = 'Katalogo';
const APK_FILENAME = 'Katalogo.apk';

const rootDir = path.resolve(__dirname, '..');
const packageJsonPath = path.join(rootDir, 'package.json');
const appJsonPath = path.join(rootDir, 'app.json');
const versionJsonPath = path.join(rootDir, 'version.json');
const pendingUpdatesPath = path.join(rootDir, 'docs', 'ATUALIZACOES_PENDENTES.md');
const pendingCommitsPath = path.join(rootDir, 'docs', 'COMMITS_PENDENTES.md');
const releaseNotesPath = path.join(rootDir, 'docs', 'RELEASE_NOTES.md');
const releaseHistoryPath = path.join(rootDir, 'docs', 'HISTORICO_RELEASES.md');

const EMPTY_CYCLE_MARKER = '*(Nenhuma atualização pendente registrada neste ciclo ainda)*';

const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter((a) => a.startsWith('--')));
const positionalArgs = rawArgs.filter((a) => !a.startsWith('--'));

function suggestNextVersion(currentVersion) {
  const betaMatch = currentVersion.match(/^(.*-beta\.)(\d+)$/i);
  if (betaMatch) {
    return `${betaMatch[1]}${Number(betaMatch[2]) + 1}`;
  }
  const parts = currentVersion.split('.');
  if (parts.length === 3 && /^\d+$/.test(parts[2])) {
    parts[2] = String(Number(parts[2]) + 1);
    return parts.join('.');
  }
  return `${currentVersion}.1`;
}

function parsePendingUpdatesMarkdown() {
  if (!fs.existsSync(pendingUpdatesPath)) {
    return {
      suggestedVersion: null,
      summaryMarkdown: '',
      technicalMarkdown: '',
      topBullets: [],
      isEmptyCycle: true,
    };
  }

  const content = fs.readFileSync(pendingUpdatesPath, 'utf8');

  const suggestedMatch = content.match(/\*\*Versão Sugerida\*\*:\s*`([^`]+)`/i);
  const suggestedVersion = suggestedMatch ? suggestedMatch[1].trim() : null;

  const summaryMatch = content.match(
    /##\s*🚀\s*Resumo[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n---|\r?\n##\s*📦|$)/i
  );
  const rawSummary = summaryMatch ? summaryMatch[1].trim() : '';
  const isEmptyCycle = !rawSummary || rawSummary.includes('*(Nenhuma atualização pendente');
  const summaryMarkdown = isEmptyCycle ? '' : rawSummary;

  const techMatch = content.match(
    /##\s*📦\s*Detalhamento[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n---[\r\n\s]*##\s*🛠️|\r?\n##\s*🛠️|$)/i
  );
  const technicalMarkdown = techMatch ? techMatch[1].trim() : '';

  const topBullets = [];
  if (summaryMarkdown) {
    const lines = summaryMarkdown.split(/\r?\n/);
    for (const line of lines) {
      if (/^[*+-]\s+/.test(line)) {
        const cleaned = line
          .replace(/^[*+-]\s+/, '')
          .replace(/\*\*/g, '')
          .replace(/:$/, '')
          .trim();
        if (cleaned) topBullets.push(cleaned);
      }
    }
  }

  return {
    suggestedVersion,
    summaryMarkdown,
    technicalMarkdown,
    topBullets,
    isEmptyCycle,
  };
}

function buildGitHubReleaseNotes(version, summaryMarkdown, changelogList) {
  const bodySection = summaryMarkdown
    ? `## 🚀 Principais Novidades da v${version}\n\n${summaryMarkdown}`
    : `## 🚀 Principais Novidades da v${version}\n\n${changelogList.map((item) => `* ${item}`).join('\n')}`;

  return [
    `# 🥫 ${APP_DISPLAY_NAME} v${version}`,
    '',
    bodySection,
    '',
    '---',
    '',
    '## 📲 Instalação e Atualização (Android APK)',
    `1. Baixe o arquivo **\`${APK_FILENAME}\`** anexado abaixo na seção **Assets**.`,
    '2. Abra o arquivo no seu smartphone ou tablet Android para instalar ou atualizar mantendo todas as suas coleções e fotos locais preservadas.',
    '',
    '## 💻 Instalação e Uso no PC (Windows, macOS e Linux)',
    `1. Acesse a versão Web do **${APP_DISPLAY_NAME}** no **Google Chrome** ou **Microsoft Edge** (ou gere localmente com \`npm run build:pc\`).`,
    '2. Clique no ícone de **Instalar Aplicativo** na barra de endereços (ou em **Ajustes ➔ Instalar Katalogo no PC**) para usar em janela standalone e offline (PWA).',
    '3. Sincronize suas coleções e fotos entre o celular e o PC pelo **Google Drive**, **Supabase** ou exportando/importando o **Backup `.zip` completo** na aba **Ajustes**.',
    '',
  ].join('\n');
}

function archiveReleaseToHistory(version, dateStr, summaryMarkdown, technicalMarkdown) {
  if (!summaryMarkdown) return;

  let existingHistory = '';
  if (fs.existsSync(releaseHistoryPath)) {
    existingHistory = fs.readFileSync(releaseHistoryPath, 'utf8');
  } else {
    existingHistory = [
      `# 📜 Histórico de Releases Publicadas — ${APP_DISPLAY_NAME}`,
      '',
      'Arquivo histórico contendo o registro imutável de cada versão lançada.',
      '',
      '---',
      '',
    ].join('\n');
  }

  if (existingHistory.includes(`## 🚀 Release v${version} (`)) {
    return;
  }

  const entryLines = [
    `## 🚀 Release v${version} (${dateStr})`,
    '',
    '### Resumo de Usuário (GitHub Release Notes)',
    summaryMarkdown,
    '',
  ];

  if (technicalMarkdown && !technicalMarkdown.includes('*(Nenhuma modificação técnica')) {
    entryLines.push('### Detalhamento Técnico Consolidado', technicalMarkdown, '');
  }

  entryLines.push('---', '');

  const headerEndIdx = existingHistory.indexOf('---\n');
  if (headerEndIdx !== -1) {
    const before = existingHistory.slice(0, headerEndIdx + 4);
    const after = existingHistory.slice(headerEndIdx + 4).replace(/^\r?\n/, '');
    fs.writeFileSync(releaseHistoryPath, `${before}\n${entryLines.join('\n')}\n${after}`, 'utf8');
  } else {
    fs.writeFileSync(releaseHistoryPath, `${existingHistory}\n${entryLines.join('\n')}`, 'utf8');
  }
}

function resetPendingUpdatesForNextCycle(releasedVersion, androidVersionCode, timestampStr) {
  const nextSuggested = suggestNextVersion(releasedVersion);
  const cleanTemplate = [
    '# 📋 Atualizações Pendentes para o Próximo Release',
    '',
    `> **Versão Atual Publicada**: \`${releasedVersion}\` (Android \`versionCode: ${androidVersionCode}\`)  `,
    `> **Versão Sugerida**: \`${nextSuggested}\` (Motivo: [Aguardando novas entregas] Ciclo limpo iniciado após a release \`v${releasedVersion}\`)  `,
    `> **Última Atualização**: ${timestampStr}`,
    '',
    '> [!IMPORTANT]',
    `> **Isolamento Estrito de Ciclo**: Este arquivo acumula **exclusivamente** o que for desenvolvido a partir de agora para a futura versão (\`${nextSuggested}\`). Tudo o que pertenceu à \`v${releasedVersion}\` e versões anteriores já foi exportado para \`docs/RELEASE_NOTES.md\` e arquivado em \`docs/HISTORICO_RELEASES.md\`.`,
    '',
    '---',
    '',
    `## 🚀 Resumo do Próximo Release v${nextSuggested} (Changelog de Usuário)`,
    EMPTY_CYCLE_MARKER,
    '',
    '---',
    '',
    '## 📦 Detalhamento Técnico das Modificações',
    '',
    '### ✨ Novas Funcionalidades (Features)',
    '- *(Nenhuma modificação técnica registrada neste ciclo ainda)*',
    '',
    '### 🐛 Correções de Bugs (Fixes)',
    '- *(Nenhuma correção registrada neste ciclo ainda)*',
    '',
    '### 🧪 Testes Automatizados',
    '- *(Aguardando novos testes do ciclo)*',
    '',
    '---',
    '',
    '## 🛠️ Comando para Gerar o Próximo Release',
    '```bash',
    `npm run release ${nextSuggested}`,
    '```',
    '',
  ].join('\n');

  fs.writeFileSync(pendingUpdatesPath, cleanTemplate, 'utf8');
}

function copyFileToClipboard(filePath) {
  try {
    if (process.platform === 'win32') {
      const psCmd = `Set-Clipboard -Value (Get-Content -LiteralPath '${filePath.replace(/'/g, "''")}' -Raw -Encoding UTF8)`;
      const res = spawnSync('powershell', ['-NoProfile', '-Command', psCmd], { stdio: 'ignore' });
      return res.status === 0;
    } else if (process.platform === 'darwin') {
      const content = fs.readFileSync(filePath, 'utf8');
      const res = spawnSync('pbcopy', [], { input: content, encoding: 'utf8' });
      return res.status === 0;
    } else {
      const content = fs.readFileSync(filePath, 'utf8');
      const res = spawnSync('xclip', ['-selection', 'clipboard'], { input: content, encoding: 'utf8' });
      return res.status === 0;
    }
  } catch {
    return false;
  }
}

const RELEASE_MANAGED_FILES = [
  'package.json',
  'app.json',
  'version.json',
  'docs/RELEASE_NOTES.md',
  'docs/HISTORICO_RELEASES.md',
  'docs/ATUALIZACOES_PENDENTES.md',
  'docs/COMMITS_PENDENTES.md',
];

function extractGitStatusFilePath(porcelainLine) {
  const rawPath = porcelainLine.slice(3).trim();
  const arrowIdx = rawPath.indexOf(' -> ');
  const finalPath = arrowIdx >= 0 ? rawPath.slice(arrowIdx + 4).trim() : rawPath;
  return finalPath.replace(/^"+|"+$/g, '').replace(/\\/g, '/');
}

function assertCleanWorkingTreeForRelease(managedFiles) {
  const statusRes = spawnSync('git', ['status', '--porcelain'], {
    cwd: rootDir,
    encoding: 'utf8',
  });
  if (statusRes.status !== 0) return;

  const managedSet = new Set(managedFiles.map((f) => f.replace(/\\/g, '/')));
  const lines = (statusRes.stdout || '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  const dirtyFiles = [];

  for (const line of lines) {
    const filePath = extractGitStatusFilePath(line);
    if (!filePath) continue;
    if (!managedSet.has(filePath)) {
      dirtyFiles.push(filePath);
    }
  }

  if (dirtyFiles.length > 0) {
    console.error('\n❌ [Release] Existem alterações não commitadas fora dos arquivos da release:');
    for (const f of dirtyFiles) {
      console.error(`   - ${f}`);
    }
    console.error(
      '\n   Faça o commit das suas alterações antes de gerar a release para evitar uma tag incompleta\n' +
        '   (ou passe `--allow-dirty` caso queira prosseguir conscientemente).\n'
    );
    process.exit(1);
  }
}

const parsedDoc = parsePendingUpdatesMarkdown();
const newVersionRaw = positionalArgs[0] || parsedDoc.suggestedVersion;
const changelogArg = positionalArgs[1];

if (!newVersionRaw) {
  console.log('\n❌ Informe o número da nova versão ou defina a Versão Sugerida em docs/ATUALIZACOES_PENDENTES.md.');
  console.log('Exemplo: npm run release 0.3.0 "Proxy Supabase; Temas Duais"');
  process.exit(1);
}

const cleanVersion = newVersionRaw.replace(/^v/i, '').trim();

if (!flags.has('--no-git') && !flags.has('--allow-dirty')) {
  assertCleanWorkingTreeForRelease(RELEASE_MANAGED_FILES);
}

const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
const oldVersion = pkg.version;
pkg.version = cleanVersion;
fs.writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
console.log(`✔ [package.json] Versão sincronizada: ${oldVersion} ➔ ${cleanVersion}`);

const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
let currentVersionCode = 1;
if (appJson.expo) {
  const prevExpoVersion = appJson.expo.version;
  appJson.expo.version = cleanVersion;
  if (appJson.expo.android) {
    const oldCode = appJson.expo.android.versionCode || 1;
    if (prevExpoVersion !== cleanVersion || flags.has('--force-bump')) {
      appJson.expo.android.versionCode = oldCode + 1;
      console.log(`✔ [app.json] Android versionCode incrementado: ${oldCode} ➔ ${appJson.expo.android.versionCode}`);
    } else {
      console.log(`✔ [app.json] Android versionCode mantido (${oldCode}) pois a versão já era ${cleanVersion}`);
    }
    currentVersionCode = appJson.expo.android.versionCode;
  }
}
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n', 'utf8');
console.log(`✔ [app.json] Versão atualizada no Expo: ${cleanVersion}`);

let versionManifest = {};
if (fs.existsSync(versionJsonPath)) {
  try {
    versionManifest = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
  } catch {}
}

const now = new Date();
const formattedDate = now.toISOString().split('T')[0];
const formattedTimestamp = `${formattedDate} ${now.toTimeString().slice(0, 5)}`;

const changelogList = changelogArg
  ? changelogArg.split(';').map((s) => s.trim()).filter(Boolean)
  : parsedDoc.topBullets.length > 0
    ? parsedDoc.topBullets
    : Array.isArray(versionManifest.changelog) && versionManifest.version === cleanVersion
      ? versionManifest.changelog
      : [
          `Atualização ${cleanVersion} com melhorias no Katalogo.`,
          'Correções gerais de estabilidade e performance.',
        ];

versionManifest.version = cleanVersion;
versionManifest.versionCode = currentVersionCode;
versionManifest.releaseName = `${APP_DISPLAY_NAME} v${cleanVersion}`;
versionManifest.releaseDate = formattedDate;
versionManifest.releasedAt = now.toISOString();
versionManifest.downloadUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/tag/v${cleanVersion}`;
versionManifest.apkUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/download/v${cleanVersion}/${APK_FILENAME}`;
versionManifest.changelog = changelogList;
versionManifest.highlights = changelogList;
versionManifest.forceUpdate = false;

fs.writeFileSync(versionJsonPath, JSON.stringify(versionManifest, null, 2) + '\n', 'utf8');
console.log(`✔ [version.json] Manifesto remoto sincronizado para v${cleanVersion}`);

const alreadyHasReleaseNotesForThisVersion =
  fs.existsSync(releaseNotesPath) &&
  fs.readFileSync(releaseNotesPath, 'utf8').includes(`# 🥫 ${APP_DISPLAY_NAME} v${cleanVersion}`);

if (!parsedDoc.isEmptyCycle || !alreadyHasReleaseNotesForThisVersion) {
  const releaseNotesContent = buildGitHubReleaseNotes(cleanVersion, parsedDoc.summaryMarkdown, changelogList);
  fs.writeFileSync(releaseNotesPath, releaseNotesContent, 'utf8');
  console.log(`✔ [docs/RELEASE_NOTES.md] Notas exclusivas da v${cleanVersion} geradas para o GitHub`);
} else {
  console.log(`✔ [docs/RELEASE_NOTES.md] Notas da v${cleanVersion} preservadas`);
}

if (!parsedDoc.isEmptyCycle && !flags.has('--no-reset')) {
  archiveReleaseToHistory(cleanVersion, formattedDate, parsedDoc.summaryMarkdown, parsedDoc.technicalMarkdown);
  console.log(`✔ [docs/HISTORICO_RELEASES.md] Notas da v${cleanVersion} arquivadas no histórico permanente`);

  resetPendingUpdatesForNextCycle(cleanVersion, currentVersionCode, formattedTimestamp);
  console.log(`✔ [docs/ATUALIZACOES_PENDENTES.md] Fila limpa e zerada para a próxima versão (${suggestNextVersion(cleanVersion)})!`);
}

const copied = copyFileToClipboard(releaseNotesPath);
if (copied) {
  console.log(`✔ [Clipboard] Notas da release copiadas para a área de transferência!`);
}

function recordReleaseCommitInGovernance(version, versionCode) {
  if (!fs.existsSync(pendingCommitsPath)) return;
  const content = fs.readFileSync(pendingCommitsPath, 'utf8');
  if (content.includes(`Preparação da Release v${version}`)) return;

  const entry = [
    `### ✅ Preparação da Release v${version} (versionCode ${versionCode}):`,
    '```bash',
    'git add package.json app.json version.json docs/RELEASE_NOTES.md docs/HISTORICO_RELEASES.md docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md',
    `git commit -m "chore(release): prepara versao v${version} (versionCode ${versionCode})"`,
    `git tag v${version}`,
    '```',
    '',
  ].join('\n');

  const marker = '## 📜 Histórico de Commits Recentes';
  const idx = content.indexOf(marker);
  if (idx !== -1) {
    const afterMarker = idx + marker.length;
    const updated =
      content.slice(0, afterMarker) +
      '\n\n' +
      entry +
      content.slice(afterMarker).replace(/^\r?\n+/, '');
    fs.writeFileSync(pendingCommitsPath, updated, 'utf8');
    console.log(`✔ [docs/COMMITS_PENDENTES.md] Registro da release v${version} adicionado ao histórico`);
  }
}

function getGitHubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    const res = spawnSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
    });
    if (res.status === 0 && res.stdout) {
      const match = res.stdout.match(/^password=(.+)$/m);
      if (match) return match[1].trim();
    }
  } catch {}
  return null;
}

function publishGitHubReleaseApi(version, releaseBody) {
  return new Promise((resolve) => {
    const token = getGitHubToken();
    if (!token) {
      resolve({ ok: false, reason: 'Token GitHub não encontrado' });
      return;
    }

    const payload = JSON.stringify({
      tag_name: `v${version}`,
      target_commitish: 'main',
      name: `${APP_DISPLAY_NAME} v${version}`,
      body: releaseBody,
      draft: false,
      prerelease: false,
      make_latest: 'true',
    });

    const req = https.request(
      {
        hostname: 'api.github.com',
        path: `/repos/${REPO_OWNER}/${REPO_NAME}/releases`,
        method: 'POST',
        headers: {
          'User-Agent': 'Katalogo-Release-Script',
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              const parsed = JSON.parse(data);
              resolve({ ok: true, htmlUrl: parsed.html_url });
            } catch {
              resolve({
                ok: true,
                htmlUrl: `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/tag/v${version}`,
              });
            }
          } else {
            resolve({ ok: false, reason: `HTTP ${res.statusCode}: ${data.slice(0, 200)}` });
          }
        });
      }
    );

    req.on('error', (err) => resolve({ ok: false, reason: err.message }));
    req.write(payload);
    req.end();
  });
}

(async () => {
  recordReleaseCommitInGovernance(cleanVersion, currentVersionCode);

  const existingReleaseFiles = RELEASE_MANAGED_FILES.filter((f) =>
    fs.existsSync(path.join(rootDir, f))
  );

  let pushSucceeded = false;

  if (!flags.has('--no-git')) {
    spawnSync('git', ['add', ...existingReleaseFiles], { cwd: rootDir, stdio: 'inherit' });

    const diffCached = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: rootDir });
    if (diffCached.status !== 0) {
      const commitRes = spawnSync(
        'git',
        [
          'commit',
          '-m',
          `chore(release): prepara versao v${cleanVersion} (versionCode ${currentVersionCode})`,
          '-m',
          `- Atualiza versao em package.json, app.json e version.json para ${cleanVersion}`,
          '-m',
          `- Incrementa android.versionCode para ${currentVersionCode} em app.json`,
          '-m',
          `- Gera docs/RELEASE_NOTES.md e arquiva notas da v${cleanVersion} em docs/HISTORICO_RELEASES.md`,
          '-m',
          `- Reseta docs/ATUALIZACOES_PENDENTES.md para o proximo ciclo e atualiza docs/COMMITS_PENDENTES.md`,
        ],
        { cwd: rootDir, stdio: 'inherit' }
      );
      if (commitRes.status === 0) {
        console.log(`✔ [Git] Commit da release v${cleanVersion} criado automaticamente`);
      }
    } else {
      console.log(`✔ [Git] Arquivos da release v${cleanVersion} já estavam comitados`);
    }

    spawnSync('git', ['tag', '-f', `v${cleanVersion}`], { cwd: rootDir, stdio: 'inherit' });
    console.log(`✔ [Git] Tag v${cleanVersion} criada/atualizada localmente`);

    if (!flags.has('--no-push')) {
      console.log(`⏳ [Git] Enviando branch main e tag v${cleanVersion} para o GitHub...`);
      const pushRes = spawnSync(
        'git',
        ['push', 'origin', 'main', `refs/tags/v${cleanVersion}`, '--force'],
        { cwd: rootDir, stdio: 'inherit' }
      );
      if (pushRes.status === 0) {
        pushSucceeded = true;
        console.log(`✔ [Git] Push de main e tag v${cleanVersion} concluído com sucesso!`);
      } else {
        console.log(`⚠️ [Git] O push foi bloqueado pelo repositório remoto (verifique mensagens acima).`);
      }
    }
  }

  const releaseBodyText = fs.existsSync(releaseNotesPath)
    ? fs.readFileSync(releaseNotesPath, 'utf8')
    : '';
  const githubNewReleaseUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/new?tag=v${cleanVersion}&title=${encodeURIComponent(`${APP_DISPLAY_NAME} v${cleanVersion}`)}&body=${encodeURIComponent(releaseBodyText)}`;

  let publishedOnGitHub = false;
  if (pushSucceeded && !flags.has('--no-publish')) {
    const apiResult = await publishGitHubReleaseApi(cleanVersion, releaseBodyText);
    if (apiResult.ok) {
      publishedOnGitHub = true;
      console.log(`✔ [GitHub Releases] Release v${cleanVersion} publicada automaticamente no GitHub!`);
      console.log(`   👉 ${apiResult.htmlUrl}`);
    } else {
      const ghRes = spawnSync(
        'gh',
        [
          'release',
          'create',
          `v${cleanVersion}`,
          '--title',
          `${APP_DISPLAY_NAME} v${cleanVersion}`,
          '--notes-file',
          releaseNotesPath,
          '--latest',
        ],
        { stdio: 'ignore' }
      );
      if (ghRes.status === 0) {
        publishedOnGitHub = true;
        console.log(`✔ [GitHub CLI] Release v${cleanVersion} publicada automaticamente no GitHub!`);
      }
    }
  }

  if (flags.has('--open') && process.platform === 'win32') {
    spawnSync('cmd', ['/c', 'start', '', githubNewReleaseUrl], { stdio: 'ignore' });
  }

  console.log('\n======================================================');
  console.log(`🚀 RELEASE v${cleanVersion} PROCESSADA AUTOMATICAMENTE!`);
  console.log('======================================================\n');
  if (!publishedOnGitHub) {
    console.log('🔗 Link direto com Tag, Título e Notas já preenchidos:');
    console.log(`   👉 ${githubNewReleaseUrl}\n`);
  }
})();
