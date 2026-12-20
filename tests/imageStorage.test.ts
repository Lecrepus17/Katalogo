import './setup';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanupOrphanedMediaFiles,
  clearWebMediaMemoryCache,
  getLocalMediaStorageStats,
  hasLocalMedia,
  processAndStoreImage,
  readStoredMediaBase64,
  resolveMediaDisplayUri,
  storeRestoredMediaBase64,
} from '../src/services/media/ImageStorageService';
import { mockFileSystemFiles, resetAllTestMocks, setMockPlatform } from './setup';

beforeEach(() => {
  clearWebMediaMemoryCache();
  resetAllTestMocks();
});

test('armazena imagem no Filesystem nativo Android com deduplicação por hash SHA-256', async () => {
  setMockPlatform('android');
  const first = await processAndStoreImage('file:///camera/lata1.jpg', {
    sourceWidth: 3000,
    sourceHeight: 4000,
  });
  const second = await processAndStoreImage('file:///camera/lata1.jpg', {
    sourceWidth: 3000,
    sourceHeight: 4000,
  });

  assert.equal(first.deduplicatedFromExisting, false);
  assert.equal(second.deduplicatedFromExisting, true);
  assert.equal(first.asset.sha256, second.asset.sha256);
  assert.equal(first.asset.height, 2048);
  assert.ok(first.visionBase64.length > 0);
  assert.ok(first.asset.uri.includes('katalogo_media/full/'));
  assert.ok(first.asset.thumbnailUri.includes('katalogo_media/thumbs/'));

  const b64 = await readStoredMediaBase64(first.asset);
  assert.ok(b64 && b64.length > 0);
  // Imagem armazenada em alta resolução (2048) diferente da cópia compacta enviada à IA (1024)
  assert.notEqual(b64, first.visionBase64);
});

test('armazena imagem na Web PWA e resolve dataURI exibível', async () => {
  setMockPlatform('web');
  const processed = await processAndStoreImage('data:image/jpeg;base64,abc123');
  assert.ok(processed.asset.uri.startsWith('idb://full/'));
  assert.ok(processed.asset.thumbnailUri.startsWith('data:image/jpeg;base64,'));

  const resolvedFull = await resolveMediaDisplayUri(processed.asset, false);
  assert.ok(resolvedFull.startsWith('data:image/jpeg;base64,'));
});

test('storeRestoredMediaBase64 e hasLocalMedia restauram mídia por SHA-256 em Android e Web', async () => {
  setMockPlatform('android');
  assert.equal(await hasLocalMedia('sha_restored_1'), false);
  const restoredAndroid = await storeRestoredMediaBase64(
    'sha_restored_1',
    Buffer.from('fake-jpeg').toString('base64')
  );
  assert.equal(await hasLocalMedia('sha_restored_1', restoredAndroid), true);

  setMockPlatform('web');
  assert.equal(await hasLocalMedia('sha_restored_web'), false);
  const restoredWeb = await storeRestoredMediaBase64(
    'sha_restored_web',
    Buffer.from('fake-web-jpeg').toString('base64')
  );
  assert.equal(await hasLocalMedia('sha_restored_web', restoredWeb), true);
  assert.ok(restoredWeb.uri.startsWith('idb://full/'));
});

test('limpa arquivos temporários, mede armazenamento e remove mídias órfãs no Android', async () => {
  setMockPlatform('android');
  const kept = await processAndStoreImage('file:///camera/lata_mantida.jpg', {
    sourceWidth: 1200,
    sourceHeight: 1600,
  });
  const orphan = await processAndStoreImage('file:///camera/lata_excluida.jpg', {
    sourceWidth: 1200,
    sourceHeight: 1600,
  });

  // Nenhum arquivo temporário deve sobrar em mock-cache após processAndStoreImage
  const cachedLeftovers = Array.from(mockFileSystemFiles.keys()).filter((k) =>
    k.startsWith('file:///mock-cache/')
  );
  assert.equal(cachedLeftovers.length, 0);

  const statsBefore = await getLocalMediaStorageStats();
  assert.equal(statsBefore.fullCount, 2);
  assert.equal(statsBefore.thumbCount, 2);
  assert.ok(statsBefore.totalBytes > 0);

  const cleanupRes = await cleanupOrphanedMediaFiles([kept.asset.sha256]);
  assert.equal(cleanupRes.removedFiles, 2); // full + thumb do item órfão
  assert.ok(cleanupRes.freedBytes > 0);
  assert.equal(await hasLocalMedia(kept.asset.sha256, kept.asset), true);
  assert.equal(await hasLocalMedia(orphan.asset.sha256, orphan.asset), false);

  const statsAfter = await getLocalMediaStorageStats();
  assert.equal(statsAfter.fullCount, 1);
  assert.equal(statsAfter.thumbCount, 1);
});
