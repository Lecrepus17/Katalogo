import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartMergeEngine } from '../src/services/sync/SmartMergeEngine';
import { KatalogoBackupPayload } from '../src/services/sync/types';
import { CatalogItem } from '../src/types/collection';

function makeItem(id: string, updatedAt: string, sabor: string, sha: string, driveFileId?: string): CatalogItem {
  return {
    id,
    collectionId: 'col_1',
    templateId: 'preset_beverage_cans',
    displayTitle: `Monster Energy ${sabor} (473mL)`,
    status: 'in_collection',
    tags: [],
    customFields: { marca: 'Monster Energy', sabor, volumeMl: 473 },
    media: [
      {
        id: `m_${id}`,
        sha256: sha,
        uri: `file:///${sha}.jpg`,
        thumbnailUri: `file:///${sha}_t.jpg`,
        mimeType: 'image/jpeg',
        driveFileId,
        createdAt: updatedAt,
      },
    ],
    searchTokens: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt,
  };
}

test('SmartMergeEngine aplica Last-Write-Wins, respeita tombstones e calcula diff SHA-256 de fotos', () => {
  const local: KatalogoBackupPayload = {
    schemaVersion: 1,
    exportedAt: '2026-12-10T12:00:00.000Z',
    collections: [
      {
        id: 'col_1',
        name: 'Latinhas',
        templateId: 'preset_beverage_cans',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    customTemplates: [],
    items: [
      makeItem('item_1', '2026-12-10T12:00:00.000Z', 'Ultra Branca Editada', 'sha_1'),
      makeItem('item_local_only', '2026-12-10T12:00:00.000Z', 'Mango Loco', 'sha_new_local'),
    ],
    tombstones: {
      deletedCollectionIds: [],
      deletedItemIds: ['item_deleted_locally'],
      deletedTemplateIds: [],
    },
    mediaManifest: {},
  };

  const remote: KatalogoBackupPayload = {
    schemaVersion: 1,
    exportedAt: '2026-12-10T11:00:00.000Z',
    collections: [
      {
        id: 'col_1',
        name: 'Latinhas',
        templateId: 'preset_beverage_cans',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-09T10:00:00.000Z',
      },
    ],
    customTemplates: [],
    items: [
      makeItem('item_1', '2026-12-09T12:00:00.000Z', 'Ultra Branca Antiga', 'sha_1', 'drive_file_1'),
      makeItem('item_deleted_locally', '2026-12-09T12:00:00.000Z', 'Lata Apagada', 'sha_deleted', 'drive_del'),
      makeItem('item_remote_only', '2026-12-10T11:00:00.000Z', 'Pacific Punch', 'sha_remote', 'drive_file_2'),
    ],
    tombstones: {
      deletedCollectionIds: [],
      deletedItemIds: [],
      deletedTemplateIds: [],
    },
    mediaManifest: {},
  };

  const result = SmartMergeEngine.merge(local, remote);

  // item_deleted_locally não ressuscita
  assert.equal(result.merged.items.some((i) => i.id === 'item_deleted_locally'), false);
  assert.equal(result.merged.items.length, 3);

  const item1 = result.merged.items.find((i) => i.id === 'item_1');
  assert.equal(item1?.customFields.sabor, 'Ultra Branca Editada');
  assert.equal(item1?.media[0].driveFileId, 'drive_file_1'); // driveFileId preservado

  assert.deepEqual(result.photosToUpload, ['sha_new_local']);
  assert.equal(result.photosToDownload.length, 1);
  assert.equal(result.photosToDownload[0].sha256, 'sha_remote');
});
