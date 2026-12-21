import { resetAllTestMocks, setMockPlatform } from './setup';
import test, { beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CloudSyncManager } from '../src/services/sync/CloudSyncManager';
import {
  ensureValidGoogleAccessToken,
  resolveGoogleOAuthBrokerUrl,
} from '../src/services/sync/GoogleAuthService';
import { GoogleDriveSyncService } from '../src/services/sync/GoogleDriveSyncService';
import {
  buildGitHubIssueUrl,
  hasAcceptedSupportPrivacy,
  listLocalSupportTickets,
  saveSupportPrivacyConsent,
  submitSupportTicket,
} from '../src/services/support/SupportService';

describe('Sync Reativo, Broker Client e Central de Suporte', () => {
  beforeEach(() => {
    resetAllTestMocks();
  });

  test('CloudSyncManager impede concorrencia, executa debounce e publica status', async () => {
    const manager = new CloudSyncManager();
    const statuses: string[] = [];
    const unsub = manager.subscribe((snap) => statuses.push(snap.status));

    let calls = 0;
    const [r1, r2] = await Promise.all([
      manager.runExclusive(async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 30));
        return { ok: true, message: 'OK' };
      }),
      manager.runExclusive(async () => {
        calls++;
        return { ok: true, message: 'SKIP' };
      }),
    ]);

    assert.equal(calls, 1);
    assert.equal(r1.ok, true);
    assert.equal((r2 as any).skipped, true);
    assert.equal(manager.getSnapshot().status, 'success');

    // Debounce cancela agendamento anterior e executa apenas 1x
    let debouncedRuns = 0;
    manager.scheduleDebouncedSync(async () => {
      debouncedRuns++;
      return { ok: true, message: 'D1' };
    }, 40);
    manager.scheduleDebouncedSync(async () => {
      debouncedRuns++;
      return { ok: true, message: 'D2' };
    }, 40);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(debouncedRuns, 1);
    assert.ok(statuses.includes('syncing'));
    unsub();
  });

  test('GoogleDriveSyncService.deleteCloudBackup remove pasta existente e tolera ausencia', async () => {
    const origFetch = globalThis.fetch;
    try {
      const deleted: string[] = [];
      globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (init?.method === 'DELETE') {
          deleted.push(u);
          return new Response(null, { status: 204 });
        }
        return new Response(
          JSON.stringify({ files: [{ id: 'folder_backup_1', name: 'Katalogo_Backup' }] }),
          { status: 200 }
        );
      }) as typeof fetch;

      const res = await GoogleDriveSyncService.deleteCloudBackup('tok_ok');
      assert.equal(res.ok, true);
      assert.equal(res.deletedCount, 1);
      assert.ok(deleted[0].includes('folder_backup_1'));

      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ files: [] }), { status: 200 })) as typeof fetch;
      const emptyRes = await GoogleDriveSyncService.deleteCloudBackup('tok_ok');
      assert.equal(emptyRes.ok, true);
      assert.equal(emptyRes.deletedCount, 0);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('GoogleAuthService renova token via brokerSessionHandle na Web', async () => {
    setMockPlatform('web');
    const url = resolveGoogleOAuthBrokerUrl('', 'https://proj.supabase.co');
    assert.equal(url, 'https://proj.supabase.co/functions/v1/google-oauth-broker');

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        assert.equal(parsed.action, 'refresh');
        assert.equal(parsed.session_handle, 'v1.handle.enc');
        return new Response(
          JSON.stringify({
            access_token: 'broker_fresh_token',
            session_handle: 'v1.handle.rotated',
            expires_in: 3600,
          }),
          { status: 200 }
        );
      }) as typeof fetch;

      const res = await ensureValidGoogleAccessToken({
        session: {
          accessToken: 'expired',
          brokerSessionHandle: 'v1.handle.enc',
          expiresAt: Date.now() - 10_000,
        },
        clientId: 'client-web',
        brokerUrl: url,
      });

      assert.equal(res.ok, true);
      assert.equal(res.refreshed, true);
      assert.equal(res.accessToken, 'broker_fresh_token');
      assert.equal(res.session.brokerSessionHandle, 'v1.handle.rotated');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('SupportService persiste consentimento, envia ao proxy e faz fallback local offline', async () => {
    assert.equal(await hasAcceptedSupportPrivacy(), false);
    await saveSupportPrivacyConsent(true);
    assert.equal(await hasAcceptedSupportPrivacy(), true);

    const ghUrl = buildGitHubIssueUrl({
      category: 'bug',
      title: 'Scanner falhou',
      description: 'Detalhes do erro',
    });
    assert.ok(ghUrl.includes('github.com/Lecrepus17/Katalogo/issues/new'));

    // Sucesso via proxy
    const okRes = await submitSupportTicket(
      {
        category: 'suggestion',
        severity: 'low',
        title: 'Adicionar modo escuro',
        description: 'Seria otimo ter filtro de colecao na tela inicial.',
        includeDiagnostics: true,
        diagnostics: {
          appVersion: '0.5.0',
          platform: 'web',
          collectionsCount: 2,
          itemsCount: 15,
          activePresetId: 'preset_beverage_cans',
          aiProvider: 'gemini',
          timestamp: new Date().toISOString(),
        },
      },
      {
        proxyUrl: 'https://proj.supabase.co/functions/v1/support-webhook',
        fetchImpl: (async () =>
          new Response(JSON.stringify({ ok: true, routedChannel: 'improvements' }), {
            status: 200,
          })) as typeof fetch,
      }
    );
    assert.equal(okRes.deliveredRemotely, true);
    assert.equal(okRes.channelUsed, 'supabase_proxy');

    // Fallback offline
    const offlineRes = await submitSupportTicket(
      {
        category: 'bug',
        severity: 'high',
        title: 'Sem conexao no teste',
        description: 'Simulando falha de rede durante envio do chamado.',
        includeDiagnostics: false,
      },
      {
        proxyUrl: 'https://proj.supabase.co/functions/v1/support-webhook',
        fetchImpl: (async () => {
          throw new Error('Network offline');
        }) as typeof fetch,
      }
    );
    assert.equal(offlineRes.ok, true);
    assert.equal(offlineRes.deliveredRemotely, false);
    assert.equal(offlineRes.channelUsed, 'local_fallback');

    const history = await listLocalSupportTickets();
    assert.equal(history.length, 2);
  });
});
