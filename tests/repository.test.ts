import './setup';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import { offlineRepository } from '../src/repositories/OfflineCollectionRepository';
import { resetAllTestMocks } from './setup';

beforeEach(async () => {
  offlineRepository.resetMemoryCache();
  resetAllTestMocks();
  await offlineRepository.initialize();
});

test('inicializa coleção padrão de latinhas, persiste itens e filtra por facetas offline', async () => {
  const cols = await offlineRepository.listCollections();
  assert.equal(cols.length, 1);
  assert.equal(cols[0].templateId, 'preset_beverage_cans');

  const colId = cols[0].id;
  await offlineRepository.bulkUpsertItems([
    {
      id: 'i1',
      collectionId: colId,
      templateId: 'preset_beverage_cans',
      displayTitle: '',
      status: 'in_collection',
      tags: ['energetico'],
      customFields: { marca: 'monster', sabor: 'Ultra Paradise', volumeMl: '473ml', paisOrigem: 'Brasil' },
      acquisition: { precoPago: 9.5, notaPessoal: 5 },
      media: [],
      searchTokens: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'i2',
      collectionId: colId,
      templateId: 'preset_beverage_cans',
      displayTitle: '',
      status: 'wishlist',
      tags: [],
      customFields: { marca: 'coca cola', sabor: 'Cereja', volumeMl: 350, paisOrigem: 'EUA' },
      acquisition: { precoPago: 15, notaPessoal: 4 },
      media: [],
      searchTokens: [],
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ]);

  const queried = await offlineRepository.queryFacetedItems(
    colId,
    'paradise',
    { status: 'in_collection', facets: { marca: 'monster energy' } },
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(queried.items.length, 1);
  assert.equal(queried.items[0].customFields.marca, 'Monster Energy');
  assert.equal(queried.items[0].customFields.volumeMl, 473);

  const stats = await offlineRepository.computeCollectionStats(colId, BEVERAGE_CAN_TEMPLATE);
  assert.equal(stats.totalItems, 2);
  assert.equal(stats.inCollectionCount, 1);
  assert.equal(stats.wishlistCount, 1);
  assert.equal(stats.totalEstimatedSpent, 24.5);
  assert.equal(stats.averageRating, 4.5);

  await offlineRepository.deleteItem('i2');
  const tombstones = await offlineRepository.getTombstones();
  assert.ok(tombstones.deletedItemIds.includes('i2'));
});
