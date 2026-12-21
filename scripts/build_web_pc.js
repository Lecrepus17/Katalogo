#!/usr/bin/env node

/**
 * Script de Build, Validação & Deploy do Bundle Web / Desktop PWA (Katalogo — padrão OrdoCompanion).
 *
 * Responsabilidades:
 * 1. Carrega variáveis públicas `EXPO_PUBLIC_*` de fallback definidas em `eas.json` (`build.production.env`)
 *    para garantir paridade entre Web/PC e APK (Supabase URL/Anon Key, Proxy de IA Vision).
 * 2. Executa `npx expo export -p web` gerando a saída estática (`dist/`).
 * 3. Valida a presença dos artefatos obrigatórios de PWA e callback Google OAuth em `dist/`.
 * 4. Com `--deploy`, publica automaticamente no Expo EAS Hosting (`npx eas deploy --prod`).
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');

function injectPwaHtmlEnhancements(distDir) {
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) return;

  let html = fs.readFileSync(indexPath, 'utf8');
  html = html.replace(
    '<title>Katalogo</title>',
    '<title>Katalogo — Catalogador Inteligente de Coleções</title>'
  );

  const needsManifest = !html.includes('/manifest.json');
  const needsPromptListener = !html.includes('beforeinstallprompt');
  const needsServiceWorker = !html.includes('/sw.js');

  if (needsManifest || needsPromptListener || needsServiceWorker) {
    const pwaHeadBlock = [
      '  <meta name="application-name" content="Katalogo" />',
      '  <meta name="mobile-web-app-capable" content="yes" />',
      '  <meta name="apple-mobile-web-app-capable" content="yes" />',
      '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
      '  <link rel="manifest" href="/manifest.json" />',
      '  <link rel="icon" type="image/png" sizes="192x192" href="/favicon.png" />',
      '  <link rel="apple-touch-icon" href="/icon-512.png" />',
      '  <script>',
      '    (function () {',
      "      if (typeof window === 'undefined') return;",
      '      window.__katalogoDeferredPwaPrompt = window.__katalogoDeferredPwaPrompt || null;',
      "      window.addEventListener('beforeinstallprompt', function (event) {",
      '        event.preventDefault();',
      '        window.__katalogoDeferredPwaPrompt = event;',
      '      });',
      "      window.addEventListener('appinstalled', function () {",
      '        window.__katalogoDeferredPwaPrompt = null;',
      '      });',
      '      if (',
      "        typeof navigator !== 'undefined' &&",
      "        'serviceWorker' in navigator &&",
      "        (window.location.protocol === 'http:' || window.location.protocol === 'https:')",
      '      ) {',
      "        window.addEventListener('load', function () {",
      "          navigator.serviceWorker.register('/sw.js').catch(function () {});",
      '        });',
      '      }',
      '    })();',
      '  </script>',
      '  <style>',
      '    html, body, #root {',
      '      height: 100%;',
      '      width: 100%;',
      '      margin: 0;',
      '      padding: 0;',
      '      background-color: #0B0F17;',
      '    }',
      '  </style>',
    ].join('\n');

    if (html.includes('</head>')) {
      html = html.replace('</head>', `${pwaHeadBlock}\n</head>`);
    }
  }

  fs.writeFileSync(indexPath, html, 'utf8');
}

function verifyWebDistArtifacts(distDir) {
  const requiredFiles = [
    'index.html',
    'manifest.json',
    'sw.js',
    'favicon.png',
    'icon-512.png',
    'icon.png',
    'oauthredirect.html',
    path.join('oauthredirect', 'index.html'),
    path.join('privacy', 'index.html'),
    path.join('terms', 'index.html'),
  ];

  const missing = [];
  const invalid = [];

  for (const relPath of requiredFiles) {
    const fullPath = path.join(distDir, relPath);
    if (!fs.existsSync(fullPath)) {
      missing.push(relPath.replace(/\\/g, '/'));
    }
  }

  const indexPath = path.join(distDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    const html = fs.readFileSync(indexPath, 'utf8');
    if (!html.includes('/manifest.json')) {
      invalid.push('index.html não referencia /manifest.json');
    }
    if (!html.includes('beforeinstallprompt')) {
      invalid.push('index.html não contém listener beforeinstallprompt');
    }
    if (!html.includes('/sw.js')) {
      invalid.push('index.html não registra /sw.js');
    }
  }

  return {
    ok: missing.length === 0 && invalid.length === 0,
    missing,
    invalid,
  };
}

function resolveOutputDir(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--output-dir' && args[i + 1]) {
      return path.resolve(rootDir, args[i + 1]);
    }
    if (arg.startsWith('--output-dir=')) {
      return path.resolve(rootDir, arg.slice('--output-dir='.length));
    }
  }
  return path.join(rootDir, 'dist');
}

function readEnvKeysFromDotEnv(envPath) {
  const keys = new Set();
  if (!fs.existsSync(envPath)) return keys;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim();
      if (v) keys.add(k);
    }
  }
  return keys;
}

function buildExportEnv() {
  const mergedEnv = { ...process.env };
  const dotEnvKeys = readEnvKeysFromDotEnv(path.join(rootDir, '.env'));
  const easPath = path.join(rootDir, 'eas.json');

  if (fs.existsSync(easPath)) {
    try {
      const easJson = JSON.parse(fs.readFileSync(easPath, 'utf8'));
      const prodEnv = easJson?.build?.production?.env || {};
      for (const [key, value] of Object.entries(prodEnv)) {
        if (
          key.startsWith('EXPO_PUBLIC_') &&
          typeof value === 'string' &&
          value.trim() &&
          !mergedEnv[key] &&
          !dotEnvKeys.has(key)
        ) {
          mergedEnv[key] = value;
        }
      }
    } catch {}
  }

  const requiredPublicVars = [
    'EXPO_PUBLIC_SUPABASE_URL',
    'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  ];

  const missing = requiredPublicVars.filter(
    (key) => !mergedEnv[key] && !dotEnvKeys.has(key)
  );

  if (missing.length > 0) {
    console.warn(
      `\n⚠️ [Web/PC Build] Variável(is) pública(s) ausente(s): ${missing.join(', ')}.\n` +
        '   Configure-as em eas.json (build.production.env) ou no provedor de hospedagem.'
    );
  }

  return mergedEnv;
}

function runCli() {
  const rawArgs = process.argv.slice(2);
  const shouldDeploy = rawArgs.includes('--deploy');
  const exportArgs = rawArgs.filter((a) => a !== '--deploy');
  const distDir = resolveOutputDir(exportArgs);

  const exportEnv = buildExportEnv();

  console.log('\n⏳ [Web/PC Build] Exportando bundle estático Expo Web (Katalogo)...');
  let exportRes;
  try {
    const expoCliPath = require.resolve('expo/bin/cli');
    exportRes = spawnSync(
      process.execPath,
      [expoCliPath, 'export', '-p', 'web', ...exportArgs],
      {
        cwd: rootDir,
        env: exportEnv,
        stdio: 'inherit',
      }
    );
  } catch {
    exportRes = spawnSync('npx', ['expo', 'export', '-p', 'web', ...exportArgs], {
      cwd: rootDir,
      env: exportEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
  }

  if (exportRes.status !== 0) {
    console.error('❌ [Web/PC Build] Falha ao executar `npx expo export -p web`.');
    process.exit(exportRes.status || 1);
  }

  injectPwaHtmlEnhancements(distDir);

  const verification = verifyWebDistArtifacts(distDir);
  if (!verification.ok) {
    if (verification.missing.length > 0) {
      console.error(
        `❌ [Web/PC Build] Artefatos obrigatórios ausentes em dist/: ${verification.missing.join(', ')}`
      );
    }
    if (verification.invalid.length > 0) {
      console.error(
        `❌ [Web/PC Build] Falhas de integridade em dist/: ${verification.invalid.join('; ')}`
      );
    }
    process.exit(1);
  }

  console.log('✔ [Web/PC Build] Todos os artefatos PWA Desktop e /oauthredirect validados com sucesso!');

  if (shouldDeploy) {
    console.log('\n⏳ [EAS Hosting] Publicando bundle Web em produção (`npx eas deploy --prod`)...');
    const deployRes = spawnSync('npx', ['eas', 'deploy', '--prod', '--non-interactive'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (deployRes.status !== 0) {
      console.error('❌ [EAS Hosting] Falha ao publicar no EAS Hosting (`npx eas deploy --prod`).');
      process.exit(deployRes.status || 1);
    }
    console.log('✔ [EAS Hosting] Versão Web do Katalogo publicada com sucesso!');
  }
}

if (require.main === module) {
  runCli();
}

module.exports = {
  injectPwaHtmlEnhancements,
  verifyWebDistArtifacts,
};
