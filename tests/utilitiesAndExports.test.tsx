import './setup';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { AppErrorBoundary } from '../src/components/AppErrorBoundary';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import { CatalogItem } from '../src/types/collection';
import { buildCollectionCsv } from '../src/utils/csvExport';
import { triggerDuplicateVerdictHaptic } from '../src/utils/haptics';
import { buildShareableItemListText } from '../src/utils/listShareExport';
import { mockHapticCalls, setMockPlatform } from './setup';
import { cleanup, renderWithProviders } from './frontendTestUtils';

afterEach(async () => {
  await cleanup();
});

const SAMPLE_ITEMS: CatalogItem[] = [
  {
    id: 'can_1',
    collectionId: 'col_1',
    templateId: 'preset_beverage_cans',
    displayTitle: 'Monster Energy Ultra Branca',
    status: 'in_collection',
    codigoBarras: '070847022305',
    tags: ['energetico', 'zero'],
    customFields: {
      marca: 'Monster Energy',
      linha: 'Ultra',
      sabor: 'Zero Ultra, "Branca"',
      volumeMl: 473,
    },
    acquisition: { precoPago: 9.9, localCompra: 'Mercado Central', notaPessoal: 5 },
    media: [],
    searchTokens: ['monster', 'ultra', 'branca'],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'can_2',
    collectionId: 'col_1',
    templateId: 'preset_beverage_cans',
    displayTitle: 'Red Bull Summer Maracujá',
    status: 'wishlist',
    tags: [],
    customFields: { marca: 'Red Bull', sabor: 'Maracujá', volumeMl: 250 },
    media: [],
    searchTokens: ['red', 'bull', 'maracuja'],
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
  },
  {
    id: 'can_3',
    collectionId: 'col_1',
    templateId: 'preset_beverage_cans',
    displayTitle: 'Coca-Cola Creations Y3000',
    status: 'duplicate_trade',
    tags: [],
    customFields: { marca: 'Coca-Cola', sabor: 'Y3000', volumeMl: 310 },
    media: [],
    searchTokens: ['coca', 'y3000'],
    createdAt: '2026-12-03T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
];

test('buildCollectionCsv gera UTF-8 com BOM e escapa vírgulas/aspas no padrão RFC 4180', () => {
  const csv = buildCollectionCsv(SAMPLE_ITEMS, BEVERAGE_CAN_TEMPLATE, 'Latinhas');
  assert.ok(csv.startsWith('\uFEFFColeção,Título,Status,'));
  assert.ok(csv.includes('"Zero Ultra, ""Branca"""'));
  assert.ok(csv.includes('9.90'));
  assert.ok(csv.includes('070847022305'));
});

test('buildShareableItemListText formata Wishlist, Repetidas e lista vazia corretamente', () => {
  const wish = buildShareableItemListText({
    collectionName: 'Minhas Latinhas',
    items: SAMPLE_ITEMS,
    template: BEVERAGE_CAN_TEMPLATE,
    filterStatus: 'wishlist',
  });
  assert.ok(wish.includes('Wishlist'));
  assert.ok(wish.includes('Red Bull Summer Maracujá'));
  assert.ok(!wish.includes('Monster Energy Ultra Branca'));

  const trades = buildShareableItemListText({
    collectionName: 'Minhas Latinhas',
    items: SAMPLE_ITEMS,
    template: BEVERAGE_CAN_TEMPLATE,
    filterStatus: 'duplicate_trade',
  });
  assert.ok(trades.includes('Repetidas p/ Troca'));
  assert.ok(trades.includes('Coca-Cola Creations Y3000'));

  const empty = buildShareableItemListText({
    collectionName: 'Vazia',
    items: [],
    template: BEVERAGE_CAN_TEMPLATE,
    filterStatus: 'wishlist',
  });
  assert.ok(empty.includes('Nenhum item'));
});

test('triggerDuplicateVerdictHaptic dispara alerta warning/success apenas fora da Web', () => {
  setMockPlatform('web');
  triggerDuplicateVerdictHaptic('exact_owned');
  assert.equal(mockHapticCalls.length, 0);

  setMockPlatform('android');
  triggerDuplicateVerdictHaptic('exact_owned');
  triggerDuplicateVerdictHaptic('not_found');
  assert.equal(mockHapticCalls.length, 2);
  assert.equal(mockHapticCalls[0].arg, 'warning');
  assert.equal(mockHapticCalls[1].arg, 'success');
});

test('AppErrorBoundary captura falhas de renderização e oferece recuperação + backup de emergência', async () => {
  let shouldThrow = true;
  const BrokenChild = () => {
    if (shouldThrow) throw new Error('Falha simulada de render');
    return <div>Recuperado</div>;
  };

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const view = await renderWithProviders(
      <AppErrorBoundary>
        <BrokenChild />
      </AppErrorBoundary>
    );
    assert.ok(view.getByText('Algo inesperado aconteceu'));
    assert.ok(view.getByText(/Falha simulada de render/));
    assert.ok(view.getByTestId('error-boundary-export-btn'));

    shouldThrow = false;
    await view.firePress(view.getByTestId('error-boundary-retry-btn'));
    assert.ok(view.getByText('Recuperado'));
  } finally {
    console.error = originalConsoleError;
  }
});
