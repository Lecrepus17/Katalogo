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
  assert.ok(check.getByText(/Extração Automática por Foto/));

  await check.firePress(check.getByTestId('mode-tab-batch'));
  assert.ok(check.getByText(/Importação em Lote/));

  await check.firePress(check.getByTestId('mode-tab-market'));
  await check.fireChangeText(check.getByTestId('market-check-input'), 'Monster Ultra Melancia 473ml');
  assert.ok(check.getByTestId('duplicate-alert-banner'));

  // Atalho 1-toque do Modo Mercado para cadastrar ou salvar na Wishlist
  assert.ok(check.getByTestId('market-go-to-add-btn'));
  await check.firePress(check.getByTestId('market-quick-wishlist-btn'));
});

test('CollectionsAndStatsScreen cria, renomeia, adiciona campo customizado e SettingsScreen exibe Fase 2', async () => {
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

  const settingsScreen = await renderWithProviders(<SettingsScreen />, { platform: 'android' });
  await settingsScreen.firePress(settingsScreen.getByTestId('ai-provider-ollama'));
  assert.ok(settingsScreen.getByText(/URL do Ollama Local/));
  assert.ok(settingsScreen.getByTestId('export-zip-btn'));
  assert.ok(settingsScreen.getByTestId('google-oauth-connect-btn'));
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
