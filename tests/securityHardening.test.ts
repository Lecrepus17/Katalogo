import {
  getMockSecureStoreSnapshot,
  resetAllTestMocks,
  setMockPlatform,
} from './setup';
import test, { beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearAllSecureItems,
  getSecureItem,
  resetMemorySecureStorageForTest,
  sanitizeSecureKey,
  setSecureItem,
  SECURE_STORAGE_KEYS,
} from '../src/utils/secureStorage';
import {
  handleGoogleOAuthBrokerRequest,
  sealRefreshTokenHandle,
  unsealRefreshTokenHandle,
} from '../supabase/functions/google-oauth-broker/index';
import {
  computeExpectedSupportSignature,
  handleSupportWebhookRequest,
  RATE_LIMIT_MAX_REQUESTS,
  resetIpRateLimitHistory,
} from '../supabase/functions/support-webhook/index';
import {
  computeSupportTicketSignature,
  sanitizeDiscordText,
} from '../src/utils/secretObfuscator';

describe('Security Hardening — Cofre Seguro, OAuth Broker, Support Webhook e Auditoria', () => {
  beforeEach(() => {
    resetAllTestMocks();
    resetMemorySecureStorageForTest();
    resetIpRateLimitHistory();
  });

  test('secureStorage isola Android SecureStore, Web sessionStorage e RAM sem usar localStorage', async () => {
    assert.equal(sanitizeSecureKey('@katalogo:token/v1'), '_katalogo_token_v1');

    setMockPlatform('android');
    await setSecureItem('@katalogo:token/v1', 'secret-android');
    assert.equal(await getSecureItem('@katalogo:token/v1'), 'secret-android');
    assert.equal(getMockSecureStoreSnapshot()['_katalogo_token_v1'], 'secret-android');
    assert.equal(globalThis.localStorage.getItem('_katalogo_token_v1'), null);

    setMockPlatform('web');
    await setSecureItem(SECURE_STORAGE_KEYS.DRIVE_ACCESS_TOKEN, 'web-tok', 'session');
    assert.equal(
      globalThis.sessionStorage.getItem(SECURE_STORAGE_KEYS.DRIVE_ACCESS_TOKEN),
      'web-tok'
    );
    assert.equal(
      globalThis.localStorage.getItem(SECURE_STORAGE_KEYS.DRIVE_ACCESS_TOKEN),
      null
    );

    await setSecureItem(SECURE_STORAGE_KEYS.DRIVE_REFRESH_TOKEN, 'ram-only-tok', 'memory');
    assert.equal(
      globalThis.sessionStorage.getItem(SECURE_STORAGE_KEYS.DRIVE_REFRESH_TOKEN),
      null
    );
    assert.equal(
      globalThis.localStorage.getItem(SECURE_STORAGE_KEYS.DRIVE_REFRESH_TOKEN),
      null
    );
    assert.equal(
      await getSecureItem(SECURE_STORAGE_KEYS.DRIVE_REFRESH_TOKEN, 'memory'),
      'ram-only-tok'
    );

    await clearAllSecureItems();
    assert.equal(await getSecureItem(SECURE_STORAGE_KEYS.DRIVE_ACCESS_TOKEN, 'session'), null);
    assert.equal(await getSecureItem(SECURE_STORAGE_KEYS.DRIVE_REFRESH_TOKEN, 'memory'), null);
  });

  test('google-oauth-broker cifra handle AES-256-GCM, bloqueia origem invalida e renova/revoga sessao', async () => {
    const sealed = await sealRefreshTokenHandle('ref_123_abc', 'seed-secret');
    assert.ok(sealed.startsWith('v1.'));
    assert.equal(await unsealRefreshTokenHandle(sealed, 'seed-secret'), 'ref_123_abc');

    const envMap: Record<string, string> = {
      GOOGLE_CLIENT_SECRET_WEB: 'super-secret-web',
      GOOGLE_OAUTH_SESSION_ENC_KEY: 'enc-seed-2026',
    };
    const deps = {
      getEnv: (k: string) => envMap[k],
      fetchImpl: (async (url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (u.includes('/revoke')) {
          return new Response('', { status: 200 });
        }
        const body = String(init?.body || '');
        if (body.includes('invalid_grant_tok')) {
          return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
        }
        return new Response(
          JSON.stringify({
            access_token: 'new_access_tok',
            refresh_token: 'new_refresh_tok',
            expires_in: 3600,
          }),
          { status: 200 }
        );
      }) as typeof fetch,
    };

    // Origem bloqueada
    const blocked = await handleGoogleOAuthBrokerRequest(
      new Request('https://example.com/broker', {
        method: 'GET',
        headers: { Origin: 'https://malicious.evil' },
      }),
      deps
    );
    assert.equal(blocked.status, 403);

    // Exchange válido
    const exchangeRes = await handleGoogleOAuthBrokerRequest(
      new Request('https://example.com/broker', {
        method: 'POST',
        headers: { Origin: 'https://katalogo.expo.app', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'exchange',
          code: 'auth_code_ok',
          redirect_uri: 'https://katalogo.expo.app/oauthredirect',
        }),
      }),
      deps
    );
    assert.equal(exchangeRes.status, 200);
    const exchangeJson = (await exchangeRes.json()) as any;
    assert.equal(exchangeJson.access_token, 'new_access_tok');
    assert.ok(String(exchangeJson.session_handle).startsWith('v1.'));

    // Refresh válido
    const refreshRes = await handleGoogleOAuthBrokerRequest(
      new Request('https://example.com/broker', {
        method: 'POST',
        headers: { Origin: 'https://katalogo.expo.app', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'refresh',
          session_handle: exchangeJson.session_handle,
        }),
      }),
      deps
    );
    assert.equal(refreshRes.status, 200);

    // Refresh com erro permanente invalid_grant
    const revokedHandle = await sealRefreshTokenHandle('invalid_grant_tok', 'enc-seed-2026');
    const permRes = await handleGoogleOAuthBrokerRequest(
      new Request('https://example.com/broker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refresh', session_handle: revokedHandle }),
      }),
      deps
    );
    assert.equal(permRes.status, 401);
    const permJson = (await permRes.json()) as any;
    assert.equal(permJson.requires_reauth, true);

    // Revoke
    const revokeRes = await handleGoogleOAuthBrokerRequest(
      new Request('https://example.com/broker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke', session_handle: exchangeJson.session_handle }),
      }),
      deps
    );
    assert.equal(revokeRes.status, 200);
  });

  test('support-webhook valida assinatura, sanitiza mencoes, roteia canais e aplica rate-limit', async () => {
    const sentUrls: string[] = [];
    const sentBodies: string[] = [];
    const deps = {
      getEnv: (k: string) =>
        ({
          DISCORD_BUGS_WEBHOOK_URL: 'https://discord.com/api/webhooks/1/bugs',
          DISCORD_SUGGESTIONS_WEBHOOK_URL: 'https://discord.com/api/webhooks/2/sug',
          DISCORD_SUPPORT_WEBHOOK_URL: 'https://discord.com/api/webhooks/3/gen',
        })[k],
      fetchImpl: (async (url: RequestInfo | URL, init?: RequestInit) => {
        sentUrls.push(String(url));
        sentBodies.push(String(init?.body || ''));
        return new Response(null, { status: 204 });
      }) as typeof fetch,
      nowMs: () => 1766286000000,
    };

    const ts = '2026-12-21T03:00:00.000Z';
    const sigClient = computeSupportTicketSignature(ts, 'bug', 'Erro no scanner @everyone');
    const sigServer = computeExpectedSupportSignature(ts, 'bug', 'Erro no scanner @everyone');
    assert.equal(sigClient, sigServer);
    assert.ok(!sanitizeDiscordText('@everyone @here').includes('@everyone'));

    // Assinatura inválida -> 401
    const unauth = await handleSupportWebhookRequest(
      new Request('https://example.com/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-katalogo-signature': 'bad', 'x-katalogo-timestamp': ts },
        body: JSON.stringify({ category: 'bug', title: 'Teste', description: 'Descricao valida aqui' }),
      }),
      deps
    );
    assert.equal(unauth.status, 401);

    // Envia até o limite permitido
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS; i++) {
      const cat = i === 0 ? 'bug' : 'suggestion';
      const title = `Chamado @everyone ${i}`;
      const sig = computeSupportTicketSignature(ts, cat, title);
      const okRes = await handleSupportWebhookRequest(
        new Request('https://example.com/support', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '203.0.113.10',
            'x-katalogo-signature': sig,
            'x-katalogo-timestamp': ts,
          },
          body: JSON.stringify({
            category: cat,
            title,
            description: 'Descricao detalhada para validacao do proxy.',
            diagnostics: { appVersion: '0.5.0', platform: 'android', collectionsCount: 1, itemsCount: 5, aiProvider: 'gemini' },
          }),
        }),
        deps
      );
      assert.equal(okRes.status, 200);
    }

    assert.equal(sentUrls[0], 'https://discord.com/api/webhooks/1/bugs');
    assert.equal(sentUrls[1], 'https://discord.com/api/webhooks/2/sug');
    assert.ok(!sentBodies[0].includes('"@everyone"'));
    assert.ok(sentBodies[0].includes('\\u200beveryone') || sentBodies[0].includes('\u200beveryone'));

    // Próximo chamado excede rate-limit -> 429
    const overflowSig = computeSupportTicketSignature(ts, 'bug', 'Excesso');
    const limited = await handleSupportWebhookRequest(
      new Request('https://example.com/support', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.10',
          'x-katalogo-signature': overflowSig,
          'x-katalogo-timestamp': ts,
        },
        body: JSON.stringify({ category: 'bug', title: 'Excesso', description: 'Descricao detalhada aqui' }),
      }),
      deps
    );
    assert.equal(limited.status, 429);
  });

  test('Auditoria estatica: nenhum segredo privado hardcoded em src/ ou eas.json', () => {
    const root = path.resolve(__dirname, '..');
    const targets: string[] = [path.join(root, 'eas.json')];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|json)$/.test(entry.name)) targets.push(full);
      }
    };
    walk(path.join(root, 'src'));

    const forbiddenPatterns: Array<{ name: string; regex: RegExp }> = [
      { name: 'Google AIza key', regex: /AIza[0-9A-Za-z\-_]{35}/ },
      { name: 'Groq key', regex: /gsk_[0-9A-Za-z]{20,}/ },
      { name: 'OpenRouter key', regex: /sk-or-v1-[0-9a-f]{20,}/ },
      { name: 'Discord Webhook URL', regex: /https:\/\/discord\.com\/api\/webhooks\/\d+\// },
      { name: 'Supabase service_role JWT claim', regex: /"role"\s*:\s*"service_role"/ },
    ];

    const leaks: string[] = [];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of forbiddenPatterns) {
        if (pat.regex.test(content)) {
          leaks.push(`${path.relative(root, file)} (${pat.name})`);
        }
      }
    }

    assert.deepEqual(leaks, [], `Segredos vazados detectados: ${leaks.join(', ')}`);
  });
});
