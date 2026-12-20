import './setup';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import SettingsScreen from '../src/app/(tabs)/settings';
import { UpdateNotificationModal } from '../src/components/UpdateNotificationModal';
import {
  AppUpdateCheckerService,
  compareSemver,
  compareSemVer,
  GITHUB_RELEASES_LATEST_URL,
  normalizeChangelog,
  RemoteVersionManifest,
  UpdateCheckResult,
} from '../src/services/sync/AppUpdateService';
import { mockLinkingCalls } from './setup';
import { cleanup, renderWithProviders } from './frontendTestUtils';

const originalFetch = globalThis.fetch;

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await cleanup();
});

test('compareSemver / compareSemVer compara versões padrão, prefixo v e pré-lançamentos', () => {
  assert.equal(compareSemVer, compareSemver);
  assert.equal(compareSemver('0.3.0', '0.3.0'), 0);
  assert.equal(compareSemver('v0.3.0', '0.3.0'), 0);
  assert.equal(compareSemver('0.4.0', '0.3.0'), 1);
  assert.equal(compareSemver('1.0.0', '0.9.9'), 1);
  assert.equal(compareSemver('0.2.9', '0.3.0'), -1);
  assert.equal(compareSemver('0.4.0-beta.2', '0.4.0-beta.1'), 1);
  assert.equal(compareSemver('0.4.0-beta.10', '0.4.0-beta.2'), 1);
  assert.equal(compareSemver('0.4.0-rc.1', '0.4.0-beta.9'), 1);
  assert.equal(compareSemver('0.4.0-beta.1', '0.4.0-beta.2'), -1);
  assert.equal(compareSemver('0.4.0-beta.2', '0.4.0-beta.2'), 0);
});

test('normalizeChangelog limpa bullets, cabeçalhos markdown e entradas vazias', () => {
  assert.deepEqual(
    normalizeChangelog([
      '• Pop-up de atualização',
      '- Redirecionamento automático para última release',
      '* Melhorias de estabilidade',
      'Zoom em alta resolução',
    ]),
    [
      'Pop-up de atualização',
      'Redirecionamento automático para última release',
      'Melhorias de estabilidade',
      'Zoom em alta resolução',
    ]
  );

  assert.deepEqual(
    normalizeChangelog(`
# Katalogo v0.4.0
## Novidades
- Novo modal de atualização
* Fallback para GitHub Releases
• Dispensa por 24h
    `),
    [
      'Novo modal de atualização',
      'Fallback para GitHub Releases',
      'Dispensa por 24h',
    ]
  );

  assert.deepEqual(normalizeChangelog(undefined), []);
  assert.deepEqual(normalizeChangelog(''), []);
  assert.deepEqual(normalizeChangelog([]), []);
});

test('AppUpdateCheckerService detecta atualização opcional, obrigatória, app em dia e fallback GitHub API', async () => {
  const service = new AppUpdateCheckerService('https://mock.test/version.json', 'https://mock.test/releases/latest');
  service.getCurrentVersion = () => '0.3.0';

  const optionalManifest: RemoteVersionManifest = {
    version: '0.4.0',
    minVersion: '0.2.0',
    releaseName: 'Katalogo v0.4.0',
    releaseDate: '2026-12-20T12:00:00.000Z',
    downloadUrl: 'https://github.com/Lecrepus17/Katalogo/releases/tag/v0.4.0',
    apkUrl: 'https://github.com/Lecrepus17/Katalogo/releases/download/v0.4.0/Katalogo.apk',
    changelog: ['Pop-up automático de atualização', 'Link direto para última release'],
    forceUpdate: false,
  };

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.startsWith('https://mock.test/version.json')) {
      return new Response(JSON.stringify(optionalManifest), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(null, { status: 404 });
  };

  const optRes = await service.checkForAppUpdate();
  assert.ok(optRes);
  assert.equal(optRes.hasUpdate, true);
  assert.equal(optRes.isMandatory, false);
  assert.equal(optRes.isDismissed, false);
  assert.equal(optRes.latestVersion, '0.4.0');
  assert.equal(optRes.apkUrl, optionalManifest.apkUrl);
  assert.equal(optRes.changelog.length, 2);

  // forceUpdate = true
  service.fetchRemoteManifest = async () => ({ ...optionalManifest, forceUpdate: true });
  const forcedRes = await service.checkForAppUpdate();
  assert.ok(forcedRes);
  assert.equal(forcedRes.isMandatory, true);

  // minVersion > currentVersion
  service.fetchRemoteManifest = async () => ({ ...optionalManifest, minVersion: '0.4.0', forceUpdate: false });
  const minRes = await service.checkForAppUpdate();
  assert.ok(minRes);
  assert.equal(minRes.isMandatory, true);

  // App já atualizado
  service.getCurrentVersion = () => '0.4.0';
  service.fetchRemoteManifest = async () => optionalManifest;
  const upToDateRes = await service.checkForAppUpdate();
  assert.ok(upToDateRes);
  assert.equal(upToDateRes.hasUpdate, false);

  // Fallback para GitHub Releases API quando version.json falha
  const fallbackService = new AppUpdateCheckerService(
    'https://mock.test/broken-version.json',
    'https://mock.test/gh-latest'
  );
  fallbackService.getCurrentVersion = () => '0.3.0';
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.startsWith('https://mock.test/broken-version.json')) {
      return new Response(null, { status: 500 });
    }
    if (url.startsWith('https://mock.test/gh-latest')) {
      return new Response(
        JSON.stringify({
          tag_name: 'v0.5.0',
          name: 'Katalogo v0.5.0',
          body: '- Novidade via API GitHub\n- Correção de sync',
          html_url: 'https://github.com/Lecrepus17/Katalogo/releases/tag/v0.5.0',
          published_at: '2026-12-21T15:00:00.000Z',
          assets: [
            {
              name: 'Katalogo.apk',
              browser_download_url:
                'https://github.com/Lecrepus17/Katalogo/releases/download/v0.5.0/Katalogo.apk',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(null, { status: 404 });
  };

  const ghRes = await fallbackService.checkForAppUpdate();
  assert.ok(ghRes);
  assert.equal(ghRes.hasUpdate, true);
  assert.equal(ghRes.latestVersion, '0.5.0');
  assert.equal(
    ghRes.apkUrl,
    'https://github.com/Lecrepus17/Katalogo/releases/download/v0.5.0/Katalogo.apk'
  );
  assert.deepEqual(ghRes.changelog, ['Novidade via API GitHub', 'Correção de sync']);

  // Retorno null seguro offline
  globalThis.fetch = async () => {
    throw new Error('Offline');
  };
  const offlineRes = await fallbackService.checkForAppUpdate();
  assert.equal(offlineRes, null);
});

test('AppUpdateCheckerService gerencia dispensa por 24h, plataforma e bypass com forceCheck', async () => {
  const service = new AppUpdateCheckerService();
  service.getCurrentVersion = () => '0.3.0';

  assert.equal(service.shouldAutoPromptForUpdates('web'), false);
  assert.equal(service.shouldAutoPromptForUpdates('android'), true);
  assert.equal(service.shouldAutoPromptForUpdates('ios'), true);

  await service.clearDismissedUpdate();
  assert.equal(await service.isUpdateDismissed('0.4.0'), false);

  await service.dismissUpdate('0.4.0');
  assert.equal(await service.isUpdateDismissed('0.4.0'), true);
  assert.equal(await service.isUpdateDismissed('0.5.0'), false);

  service.fetchRemoteManifest = async () => ({
    version: '0.4.0',
    changelog: ['Nova versão'],
  });

  const normalCheck = await service.checkForAppUpdate(false);
  assert.ok(normalCheck);
  assert.equal(normalCheck.isDismissed, true);

  const forcedCheck = await service.checkForAppUpdate(true);
  assert.ok(forcedCheck);
  assert.equal(forcedCheck.isDismissed, false);

  await service.clearDismissedUpdate();
  assert.equal(await service.isUpdateDismissed('0.4.0'), false);
});

test('openLatestReleasePage, openDownloadUrl e openResilientApkDownload aplicam fallback para releases/latest', async () => {
  const service = new AppUpdateCheckerService();

  // Sem argumento: vai direto para /releases/latest
  const directOk = await service.openLatestReleasePage();
  assert.equal(directOk, true);
  assert.equal(mockLinkingCalls.at(-1)?.url, GITHUB_RELEASES_LATEST_URL);

  // URL 404 -> fallback automático para /releases/latest
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('inexistente.apk')) {
      return new Response(null, { status: 404 });
    }
    return new Response(null, { status: 200 });
  };

  const fallbackOk = await service.openDownloadUrl(
    'https://github.com/Lecrepus17/Katalogo/releases/download/v9.9.9/inexistente.apk'
  );
  assert.equal(fallbackOk, true);
  assert.equal(mockLinkingCalls.at(-1)?.url, GITHUB_RELEASES_LATEST_URL);

  // Cadeia apkUrl (404) -> downloadUrl (200)
  const tagUrl = 'https://github.com/Lecrepus17/Katalogo/releases/tag/v0.4.0';
  const chainOk = await service.openResilientApkDownload(
    'https://github.com/Lecrepus17/Katalogo/releases/download/v0.4.0/inexistente.apk',
    tagUrl
  );
  assert.equal(chainOk, true);
  assert.equal(mockLinkingCalls.at(-1)?.url, tagUrl);
});

test('UpdateNotificationModal renderiza no Android, aciona botões e respeita guarda Web e modo obrigatório', async () => {
  const sampleUpdate: UpdateCheckResult = {
    hasUpdate: true,
    currentVersion: '0.3.0',
    latestVersion: '0.4.0',
    releaseName: 'Katalogo v0.4.0',
    releaseDate: '2026-12-20T12:00:00.000Z',
    changelog: ['Pop-up global de atualização', 'Botão para abrir última release'],
    downloadUrl: 'https://github.com/Lecrepus17/Katalogo/releases/tag/v0.4.0',
    apkUrl: 'https://github.com/Lecrepus17/Katalogo/releases/download/v0.4.0/Katalogo.apk',
    isMandatory: false,
    isDismissed: false,
  };

  globalThis.fetch = async () => new Response(null, { status: 200 });

  let downloaded = false;
  let dismissed = false;

  const modal = await renderWithProviders(
    <UpdateNotificationModal
      visible
      updateInfo={sampleUpdate}
      onDownload={() => {
        downloaded = true;
      }}
      onDismiss={() => {
        dismissed = true;
      }}
    />,
    { platform: 'android' }
  );

  assert.ok(modal.getByText(/NOVA VERSÃO DISPONÍVEL/i));
  assert.ok(modal.getByText('Katalogo v0.4.0'));
  assert.ok(modal.getByText('v0.3.0'));
  assert.ok(modal.getByText('v0.4.0'));
  assert.ok(modal.getByText(/Lançado em:/i));
  assert.ok(modal.getByText('Pop-up global de atualização'));
  assert.ok(modal.getByText(/Todas as suas coleções, fotos e configurações são preservadas/i));

  await modal.firePress(modal.getByTestId('update-modal-download-btn'));
  assert.equal(downloaded, true);
  assert.equal(mockLinkingCalls.at(-1)?.url, sampleUpdate.apkUrl);

  await modal.firePress(modal.getByTestId('update-modal-release-btn'));
  assert.equal(mockLinkingCalls.at(-1)?.url, sampleUpdate.downloadUrl);

  await modal.firePress(modal.getByTestId('update-modal-dismiss-btn'));
  assert.equal(dismissed, true);
  await cleanup();

  // Web não exibe modal
  const webModal = await renderWithProviders(
    <UpdateNotificationModal
      visible
      updateInfo={{ ...sampleUpdate, isMandatory: true }}
      onDismiss={() => {}}
    />,
    { platform: 'web' }
  );
  assert.equal(webModal.queryByText(/NOVA VERSÃO DISPONÍVEL/i), null);
  assert.equal(webModal.queryByText(/ATUALIZAÇÃO OBRIGATÓRIA/i), null);
  await cleanup();

  // Modo obrigatório oculta "Lembrar mais tarde"
  const mandatoryModal = await renderWithProviders(
    <UpdateNotificationModal
      visible
      updateInfo={{ ...sampleUpdate, isMandatory: true }}
      onDismiss={() => {}}
    />,
    { platform: 'android' }
  );
  assert.ok(mandatoryModal.getByText(/ATUALIZAÇÃO OBRIGATÓRIA/i));
  assert.ok(mandatoryModal.getByText(/Esta atualização é necessária/i));
  assert.equal(mandatoryModal.queryByTestId('update-modal-dismiss-btn'), null);
  await cleanup();

  // visible=false ou updateInfo=null não renderiza
  const hiddenModal = await renderWithProviders(
    <UpdateNotificationModal visible={false} updateInfo={sampleUpdate} onDismiss={() => {}} />,
    { platform: 'android' }
  );
  assert.equal(hiddenModal.queryByText(/NOVA VERSÃO DISPONÍVEL/i), null);
});

test('SettingsScreen exibe botões de verificação e abertura direta da última release', async () => {
  const settings = await renderWithProviders(<SettingsScreen />, { platform: 'android' });
  assert.ok(settings.getByTestId('check-app-update-btn'));
  const openLatestBtn = settings.getByTestId('open-latest-release-btn');
  assert.ok(openLatestBtn);

  await settings.firePress(openLatestBtn);
  assert.equal(mockLinkingCalls.at(-1)?.url, GITHUB_RELEASES_LATEST_URL);
});
