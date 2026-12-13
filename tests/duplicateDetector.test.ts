import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import { CatalogItem } from '../src/types/collection';
import { detectDuplicatesAndSimilars } from '../src/utils/duplicateDetector';

const EXISTING_ITEMS: CatalogItem[] = [
  {
    id: 'can_1',
    collectionId: 'col_1',
    templateId: 'preset_beverage_cans',
    displayTitle: 'Monster Energy Ultra Zero Ultra (473mL)',
    status: 'in_collection',
    codigoBarras: '070847022305',
    tags: ['energetico'],
    customFields: {
      marca: 'Monster Energy',
      linha: 'Ultra',
      sabor: 'Zero Ultra',
      volumeMl: 473,
      edicaoOuAno: 'Padrão',
    },
    media: [
      {
        id: 'm1',
        sha256: 'abc123hash',
        uri: 'file:///a.jpg',
        thumbnailUri: 'file:///a_thumb.jpg',
        mimeType: 'image/jpeg',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    searchTokens: ['monster', 'ultra', '473ml'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'can_2',
    collectionId: 'col_1',
    templateId: 'preset_beverage_cans',
    displayTitle: 'Red Bull Summer Edition Maracujá (250mL)',
    status: 'wishlist',
    codigoBarras: '9002490255551',
    tags: [],
    customFields: {
      marca: 'Red Bull',
      linha: 'Summer Edition',
      sabor: 'Maracujá',
      volumeMl: 250,
    },
    media: [],
    searchTokens: ['red', 'bull', 'maracuja'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

test('detecta duplicata exata por hash SHA-256 e por código de barras', () => {
  const byHash = detectDuplicatesAndSimilars(
    { sha256List: ['abc123hash'], customFields: {} },
    EXISTING_ITEMS,
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(byHash.verdict, 'exact_owned');
  assert.equal(byHash.matches[0].matchType, 'sha256');
  assert.equal(byHash.matches[0].score, 1);

  const byBarcode = detectDuplicatesAndSimilars(
    { codigoBarras: '070847022305', customFields: {} },
    EXISTING_ITEMS,
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(byBarcode.verdict, 'exact_owned');
  assert.equal(byBarcode.matches[0].item.id, 'can_1');
});

test('detecta lata idêntica por campos normalizados (marca + linha + sabor + volume)', () => {
  const res = detectDuplicatesAndSimilars(
    {
      customFields: {
        marca: 'monster',
        linha: 'Ultra',
        sabor: 'zero ultra',
        volumeMl: '473 ml',
      },
    },
    EXISTING_ITEMS,
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(res.verdict, 'exact_owned');
  assert.ok(res.headline.includes('já possui'));
});

test('emite alerta similar_warning para sabor/edição próxima da mesma linha', () => {
  const res = detectDuplicatesAndSimilars(
    {
      customFields: {
        marca: 'Monster Energy',
        linha: 'Ultra',
        sabor: 'Ultra Paradise',
        volumeMl: 473,
      },
    },
    EXISTING_ITEMS,
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(res.verdict, 'similar_warning');
  assert.ok(res.matches.length >= 1);
  assert.equal(res.matches[0].item.id, 'can_1');
});

test('identifica item na Wishlist e item totalmente inédito', () => {
  const wish = detectDuplicatesAndSimilars(
    {
      codigoBarras: '9002490255551',
      customFields: { marca: 'Red Bull', sabor: 'Maracuja', volumeMl: 250 },
    },
    EXISTING_ITEMS,
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(wish.verdict, 'wishlist_match');

  const fresh = detectDuplicatesAndSimilars(
    {
      customFields: { marca: 'Heineken', sabor: 'Pilsen', volumeMl: 350 },
    },
    EXISTING_ITEMS,
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(fresh.verdict, 'not_found');
  assert.equal(fresh.matches.length, 0);
});
