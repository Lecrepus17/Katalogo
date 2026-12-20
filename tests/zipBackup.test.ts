import './setup';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWebMediaMemoryCache,
  processAndStoreImage,
  readStoredMediaBase64,
} from '../src/services/media/ImageStorageService';
import {
  exportFullZipBackup,
  importFullZipBackup,
} from '../src/services/sync/BackupArchiveService';
import { GoogleDriveSyncService } from '../src/services/sync/GoogleDriveSyncService';
import { createZipArchive, extractZipArchive } from '../src/services/sync/ZipArchiveUtil';
import { CatalogItem, Collection } from '../src/types/collection';
import { base64ToUint8Array, bytesToUtf8, uint8ArrayToBase64, utf8ToBytes } from '../src/utils/binary';
import { resetAllTestMocks, setMockPlatform } from './setup';

beforeEach(() => {
  clearWebMediaMemoryCache();
  resetAllTestMocks();
});

test('createZipArchive e extractZipArchive preservam arquivos UTF-8 e binários com CRC-32', () => {
  const original = [
    { name: 'hello.txt', data: utf8ToBytes('Katalogo — Latinhas 473mL 🥫') },
    { name: 'photos/abc123.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]) },
  ];

  const zipBytes = createZipArchive(original);
  const extracted = extractZipArchive(zipBytes);

  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].name, 'hello.txt');
  assert.equal(bytesToUtf8(extracted[0].data), 'Katalogo — Latinhas 473mL 🥫');
  assert.equal(extracted[1].name, 'photos/abc123.jpg');
  assert.deepEqual(Array.from(extracted[1].data), [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
});

test('exportFullZipBackup e importFullZipBackup empacotam e restauram metadados + fotos SHA-256 (Android e Web)', async () => {
  setMockPlatform('android');
  const stored = await processAndStoreImage('file:///camera/monster_ultra.jpg');

  const collection: Collection = {
    id: 'col_zip_1',
    name: 'Latinhas ZIP',
    templateId: 'preset_beverage_cans',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  const item: CatalogItem = {
    id: 'item_zip_1',
    collectionId: collection.id,
    templateId: 'preset_beverage_cans',
    displayTitle: 'Monster Energy Zero Ultra (473mL)',
    status: 'in_collection',
    tags: ['zip'],
    customFields: { marca: 'Monster Energy', sabor: 'Zero Ultra', volumeMl: 473 },
    media: [stored.asset],
    searchTokens: ['monster', 'energy', 'zero', 'ultra', '473'],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  const sourcePayload = GoogleDriveSyncService.buildBackupPayload({
    collections: [collection],
    customTemplates: [],
    items: [item],
    tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
  });

  const exported = await exportFullZipBackup(sourcePayload);
  assert.equal(exported.photosIncluded, 1);
  assert.equal(exported.itemsCount, 1);
  assert.ok(exported.bytes.length > 50);

  // Simula novo dispositivo na Web PWA vazio importando o ZIP do Android
  clearWebMediaMemoryCache();
  resetAllTestMocks();
  setMockPlatform('web');

  const emptyLocal = GoogleDriveSyncService.buildBackupPayload({
    collections: [],
    customTemplates: [],
    items: [],
    tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
  });

  const imported = await importFullZipBackup(exported.bytes, emptyLocal);
  assert.equal(imported.itemsCount, 1);
  assert.equal(imported.collectionsCount, 1);
  assert.equal(imported.photosRestored, 1);

  const restoredMedia = imported.merged.items[0].media[0];
  assert.ok(restoredMedia.uri.startsWith('idb://full/'));
  const readBackB64 = await readStoredMediaBase64(restoredMedia);
  assert.ok(readBackB64 && readBackB64.length > 0);
});

test('uint8ArrayToBase64 e base64ToUint8Array preservam payloads grandes em múltiplos chunks (>32KB)', () => {
  const size = 40 * 1024 + 5; // não múltiplo de 3 nem de 12288
  const original = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    original[i] = (i * 31 + 17) & 0xff;
  }
  const encoded = uint8ArrayToBase64(original);
  assert.ok(encoded.length > size);
  const decoded = base64ToUint8Array(encoded);
  assert.equal(decoded.length, original.length);
  assert.deepEqual(Array.from(decoded.slice(0, 64)), Array.from(original.slice(0, 64)));
  assert.deepEqual(Array.from(decoded.slice(-64)), Array.from(original.slice(-64)));
  assert.equal(Buffer.compare(Buffer.from(decoded), Buffer.from(original)), 0);
});
