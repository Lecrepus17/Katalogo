import './setup';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWebMediaMemoryCache,
  hasLocalMedia,
  processAndStoreImage,
  readStoredMediaBase64,
  resolveMediaDisplayUri,
  storeRestoredMediaBase64,
} from '../src/services/media/ImageStorageService';
import { resetAllTestMocks, setMockPlatform } from './setup';

beforeEach(() => {
  clearWebMediaMemoryCache();
  resetAllTestMocks();
});

test('armazena imagem no Filesystem nativo Android com deduplicação por hash SHA-256', async () => {
  setMockPlatform('android');
  const first = await processAndStoreImage('file:///camera/lata1.jpg');
  const second = await processAndStoreImage('file:///camera/lata1.jpg');

  assert.equal(first.deduplicatedFromExisting, false);
  assert.equal(second.deduplicatedFromExisting, true);
  assert.equal(first.asset.sha256, second.asset.sha256);
  assert.ok(first.asset.uri.includes('katalogo_media/full/'));
  assert.ok(first.asset.thumbnailUri.includes('katalogo_media/thumbs/'));

  const b64 = await readStoredMediaBase64(first.asset);
  assert.ok(b64 && b64.length > 0);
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
