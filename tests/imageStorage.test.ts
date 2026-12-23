import './setup';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanupOrphanedMediaFiles,
  clearWebMediaMemoryCache,
  getLocalMediaStorageStats,
  hasLocalMedia,
  processAndStoreImage,
  readMediaDataUriForPrint,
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

test('readMediaDataUriForPrint converte imagens para data URI em Android e Web e limpa cache temporário', async () => {
  setMockPlatform('android');
  const stored = await processAndStoreImage('file:///camera/lata_pdf.jpg', {
    sourceWidth: 1200,
    sourceHeight: 1600,
  });

  // Converte thumbnail file:// diretamente em data URI
  const thumbDataUri = await readMediaDataUriForPrint(stored.asset);
  assert.ok(thumbDataUri && thumbDataUri.startsWith('data:image/jpeg;base64,'));
  assert.ok(!/\s/.test(thumbDataUri!));

  // Cenário pós-sync (PC -> Android): metadado traz idb://, mas arquivo existe no caminho canônico local
  const syncedDataUri = await readMediaDataUriForPrint({
    ...stored.asset,
    uri: `idb://full/${stored.asset.sha256}`,
    thumbnailUri: `idb://thumbs/${stored.asset.sha256}`,
  });
  assert.ok(syncedDataUri && syncedDataUri.startsWith('data:image/jpeg;base64,'));

  // Remove thumbnail e força fallback pela imagem full (redimensionada e com limpeza de mock-cache)
  mockFileSystemFiles.delete(stored.asset.thumbnailUri);
  const resizedFromFull = await readMediaDataUriForPrint(stored.asset);
  assert.ok(resizedFromFull && resizedFromFull.startsWith('data:image/jpeg;base64,'));
  const cachedLeftovers = Array.from(mockFileSystemFiles.keys()).filter((k) =>
    k.startsWith('file:///mock-cache/')
  );
  assert.equal(cachedLeftovers.length, 0);

  // Força redimensionamento quando thumbnail ultrapassa maxRawBytes
  mockFileSystemFiles.set(stored.asset.thumbnailUri, 'A'.repeat(200));
  const resizedLargeThumb = await readMediaDataUriForPrint(stored.asset, { maxRawBytes: 50 });
  assert.ok(resizedLargeThumb && resizedLargeThumb.startsWith('data:image/jpeg;base64,'));
  assert.equal(
    Array.from(mockFileSystemFiles.keys()).filter((k) => k.startsWith('file:///mock-cache/')).length,
    0
  );

  // Arquivo inexistente retorna null
  const missing = await readMediaDataUriForPrint({
    ...stored.asset,
    sha256: 'sha_nao_existe',
    uri: 'file:///mock-documents/katalogo_media/full/sha_nao_existe.jpg',
    thumbnailUri: 'file:///mock-documents/katalogo_media/thumbs/sha_nao_existe_thumb.jpg',
  });
  assert.equal(missing, null);

  // Web PWA: resolve data URI a partir do store Web (idb://)
  setMockPlatform('web');
  const webStored = await processAndStoreImage('data:image/jpeg;base64,webpdf123');
  const webDataUri = await readMediaDataUriForPrint({
    ...webStored.asset,
    thumbnailUri: `idb://thumbs/${webStored.asset.sha256}`,
  });
  assert.ok(webDataUri && webDataUri.startsWith('data:image/jpeg;base64,'));
});
