import './setup';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ShelfScreen from '../src/app/(tabs)/index';
import CheckAndAddScreen from '../src/app/(tabs)/check-add';
import CollectionsAndStatsScreen from '../src/app/(tabs)/collections';
import SettingsScreen from '../src/app/(tabs)/settings';
import { BarcodeScannerModal } from '../src/components/BarcodeScannerModal';
import { ImageViewerModal } from '../src/components/ImageViewerModal';
import {
  checkForAppUpdate,
  compareSemver,
} from '../src/services/sync/AppUpdateService';
import { setMockCameraPermission } from './setup';
import { cleanup, renderWithProviders } from './frontendTestUtils';

afterEach(async () => {
  await cleanup();
});

test('renderiza Prateleira, carrega exemplos e filtra por busca offline', async () => {
  const screen = await renderWithProviders(<ShelfScreen />);
  assert.ok(screen.getByTestId('katalogo-brand-logo'));
  assert.ok(screen.getByText('Minha Coleção de Latinhas'));

  const seedBtn = screen.getByTestId('seed-demo-cans-btn');
  await screen.firePress(seedBtn);
  assert.ok(screen.getByText(/Mango Loco/));
  assert.ok(screen.getByText(/Y3000/));

  // Ordenação na Prateleira virtualizada (FlatList)
  await screen.firePress(screen.getByTestId('shelf-sort-alpha_asc'));
  assert.ok(screen.getByText(/Coca-Cola/));
  await screen.firePress(screen.getByTestId('shelf-sort-volume_desc'));
  assert.ok(screen.getByText(/473 mL/));

  // Alternador Grade <-> Lista e filtros de completude
  await screen.firePress(screen.getByTestId('shelf-view-mode-btn'));
  assert.ok(screen.getByText('Grade'));
  await screen.firePress(screen.getByTestId('shelf-filter-no_photo'));
  assert.ok(screen.getByText(/Mango Loco/));
  await screen.firePress(screen.getByTestId('shelf-filter-no_barcode'));
  assert.ok(screen.getByText(/Y3000/));
  assert.equal(screen.queryByText(/Mango Loco/), null);
  await screen.firePress(screen.getByTestId('shelf-filter-no_barcode'));
  await screen.firePress(screen.getByTestId('shelf-filter-no_photo'));

  // Seleção múltipla em lote na Prateleira
  await screen.firePress(screen.getByTestId('shelf-selection-toggle-btn'));
  assert.ok(screen.getByTestId('shelf-bulk-bar'));
  await screen.firePress(screen.getByTestId('shelf-bulk-select-all'));
  assert.ok(screen.getByText('4 selecionado(s)'));
  await screen.firePress(screen.getByTestId('shelf-bulk-cancel'));

  const searchInput = screen.getByTestId('shelf-search-input');
  await screen.fireChangeText(searchInput, 'Mango');
  assert.ok(screen.getByText(/Mango Loco/));
  assert.equal(screen.queryByText(/Y3000/), null);
});

test('Modo "Já Tenho?" detecta lata cadastrada e alterna para Foto IA / Lote', async () => {
  const shelf = await renderWithProviders(<ShelfScreen />);
  await shelf.firePress(shelf.getByTestId('seed-demo-cans-btn'));
  await cleanup();

  // Sem limpar storage antes, re-renderiza CheckAndAddScreen na mesma sessão?
  // cleanup() limpa mocks, portanto renderizamos primeiro e populamos via CheckAndAdd ou botão
  const check = await renderWithProviders(<CheckAndAddScreen />);
  await check.firePress(check.getByTestId('mode-tab-single_photo'));
  assert.ok(check.getByText(/Adicionar com Foto IA/));

  await check.firePress(check.getByTestId('mode-tab-batch'));
  assert.ok(check.getByText(/Importação em Lote/));
  assert.ok(check.getByTestId('batch-pick-btn'));

  await check.firePress(check.getByTestId('mode-tab-market'));
  await check.fireChangeText(check.getByTestId('market-check-input'), 'Monster Ultra Melancia 473ml');
  assert.ok(check.getByTestId('duplicate-alert-banner'));

  // Atalho 1-toque do Modo Mercado para foto IA, cadastrar ou salvar na Wishlist
  assert.ok(check.getByTestId('market-camera-check-btn'));
  assert.ok(check.getByTestId('market-gallery-check-btn'));
  assert.ok(check.getByTestId('market-go-to-add-btn'));
  await check.firePress(check.getByTestId('market-quick-wishlist-btn'));
});

test('CollectionsAndStatsScreen cria, renomeia, adiciona campo customizado e SettingsScreen mantém APK limpo', async () => {
  const colScreen = await renderWithProviders(<CollectionsAndStatsScreen />);
  await colScreen.firePress(colScreen.getByTestId('preset-card-preset_diecast'));
  await colScreen.fireChangeText(
    colScreen.getByTestId('new-collection-name-input'),
    'Hot Wheels JDM'
  );
  await colScreen.firePress(colScreen.getByTestId('create-collection-btn'));
  assert.ok(colScreen.getByText('Painel: Hot Wheels JDM'));

  // Renomeia coleção padrão
  await colScreen.firePress(colScreen.getByTestId('edit-collection-col_default_latinhas'));
  await colScreen.fireChangeText(
    colScreen.getByTestId('edit-collection-name-col_default_latinhas'),
    'Latinhas Premium'
  );
  await colScreen.firePress(colScreen.getByTestId('save-collection-edit-col_default_latinhas'));
  assert.ok(colScreen.getByText('Latinhas Premium'));
  assert.ok(colScreen.getByTestId('collections-share-wishlist-btn'));
  assert.ok(colScreen.getByTestId('collections-share-trades-btn'));

  const settingsScreen = await renderWithProviders(<SettingsScreen />, { platform: 'android' });
  // Visão padrão limpa no APK (controles técnicos recolhidos em Opções Avançadas)
  assert.ok(settingsScreen.getByTestId('export-zip-btn'));
  assert.ok(settingsScreen.getByTestId('export-csv-btn'));
  assert.ok(settingsScreen.getByTestId('backup-health-banner'));
  assert.ok(settingsScreen.getByTestId('auto-sync-drive-switch'));
  assert.ok(settingsScreen.getByTestId('cleanup-media-btn'));
  assert.ok(settingsScreen.getByTestId('google-oauth-connect-btn'));
  assert.ok(settingsScreen.getByText(/Katalogo v0\.3\.0/));
  assert.ok(settingsScreen.getByTestId('check-app-update-btn'));
  assert.equal(settingsScreen.queryByTestId('supabase-sync-btn'), null);
  assert.equal(settingsScreen.queryByText(/URL do Ollama Local/), null);

  // Ao expandir Opções Avançadas, controles técnicos ficam disponíveis
  await settingsScreen.firePress(settingsScreen.getByTestId('settings-advanced-toggle'));
  await settingsScreen.firePress(settingsScreen.getByTestId('ai-provider-ollama'));
  assert.ok(settingsScreen.getByText(/URL do Ollama Local/));
  assert.ok(settingsScreen.getByTestId('supabase-sync-btn'));
});

test('Auditoria Android Hermes: nenhum arquivo src/ usa window/document/indexedDB sem guarda Platform.OS === web', () => {
  const srcRoot = path.resolve(__dirname, '../src');
  const files: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  }
  walk(srcRoot);

  const forbidden = /\b(window|document|localStorage|indexedDB)\b/;
  const violations: string[] = [];

  for (const file of files) {
    if (file.endsWith('+html.tsx')) continue; // Shell exclusivo de build Web
    const content = fs.readFileSync(file, 'utf8');
    if (!forbidden.test(content)) continue;
    const hasPlatformWebGuard =
      content.includes("Platform.OS === 'web'") || content.includes("Platform.OS !== 'web'");
    if (!hasPlatformWebGuard) {
      violations.push(path.relative(srcRoot, file));
    }
  }

  assert.deepEqual(violations, [], `Vazamento potencial de APIs Web no Hermes: ${violations.join(', ')}`);
});

test('BarcodeScannerModal suporta lanterna e atalho para Configurações; ImageViewerModal controla zoom', async () => {
  setMockCameraPermission({ granted: true, canAskAgain: true });
  const scanner = await renderWithProviders(
    <BarcodeScannerModal visible onClose={() => {}} onBarcodeDetected={() => {}} />,
    { platform: 'android' }
  );
  const torchBtn = scanner.getByTestId('scanner-torch-btn');
  assert.equal(scanner.getByTestId('mock-camera-view').getAttribute('data-torch'), 'false');
  await scanner.firePress(torchBtn);
  assert.equal(scanner.getByTestId('mock-camera-view').getAttribute('data-torch'), 'true');
  await cleanup();

  setMockCameraPermission({ granted: false, canAskAgain: false });
  const deniedScanner = await renderWithProviders(
    <BarcodeScannerModal visible onClose={() => {}} onBarcodeDetected={() => {}} />,
    { platform: 'android' }
  );
  assert.ok(deniedScanner.getByTestId('scanner-open-settings-btn'));
  await cleanup();

  const viewer = await renderWithProviders(
    <ImageViewerModal
      visible
      images={[{ uri: 'file:///lata.jpg', label: 'Principal' }]}
      title="Monster Ultra"
      onClose={() => {}}
    />,
    { platform: 'android' }
  );
  assert.ok(viewer.getByText('1×'));
  await viewer.firePress(viewer.getByTestId('image-viewer-zoom-in-btn'));
  assert.ok(viewer.getByText('2×'));
  await viewer.firePress(viewer.getByTestId('image-viewer-zoom-in-btn'));
  assert.ok(viewer.getByText('3×'));
  await viewer.firePress(viewer.getByTestId('image-viewer-zoom-out-btn'));
  assert.ok(viewer.getByText('2×'));
});

test('AppUpdateService compara SemVer e detecta nova versão de APK', async () => {
  assert.equal(compareSemver('0.4.0', '0.3.0'), 1);
  assert.equal(compareSemver('0.3.0', '0.3.0'), 0);
  assert.equal(compareSemver('0.2.9', '0.3.0'), -1);

  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        version: '0.4.0',
        apkUrl: 'https://github.com/Lecrepus17/Katalogo/releases/download/v0.4.0/Katalogo.apk',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const res = await checkForAppUpdate(mockFetch as typeof fetch);
  assert.equal(res.ok, true);
  assert.equal(res.updateAvailable, true);
  assert.equal(res.latestVersion, '0.4.0');
  assert.ok(res.apkUrl?.includes('v0.4.0/Katalogo.apk'));
});
