import './setup';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWebMediaMemoryCache,
  processAndStoreImage,
  storeRestoredMediaBase64,
} from '../src/services/media/ImageStorageService';
import {
  authenticateWithGoogleDrive,
  ensureValidGoogleAccessToken,
  getGoogleRedirectUri,
  isGoogleAccessTokenFresh,
  TOKEN_REFRESH_MARGIN_MS,
} from '../src/services/sync/GoogleAuthService';
import { GoogleDriveSyncService } from '../src/services/sync/GoogleDriveSyncService';
import {
  MinimalSupabaseClient,
  SupabaseSyncService,
} from '../src/services/sync/SupabaseSyncService';
import { KatalogoBackupPayload } from '../src/services/sync/types';
import { CatalogItem, Collection } from '../src/types/collection';
import { mockAuthSessionCalls, resetAllTestMocks, setMockPlatform } from './setup';

beforeEach(() => {
  clearWebMediaMemoryCache();
  resetAllTestMocks();
});

function makeCollection(): Collection {
  return {
    id: 'col_sync_1',
    name: 'Coleção Sync',
    templateId: 'preset_beverage_cans',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };
}

function makeItem(
  id: string,
  sabor: string,
  sha: string,
  driveFileId?: string
): CatalogItem {
  return {
    id,
    collectionId: 'col_sync_1',
    templateId: 'preset_beverage_cans',
    displayTitle: `Monster Energy ${sabor} (473mL)`,
    status: 'in_collection',
    tags: [],
    customFields: { marca: 'Monster Energy', sabor, volumeMl: 473 },
    media: [
      {
        id: `m_${sha}`,
        sha256: sha,
        uri: `file:///${sha}.jpg`,
        thumbnailUri: `file:///${sha}_thumb.jpg`,
        mimeType: 'image/jpeg',
        driveFileId,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    searchTokens: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  };
}

test('GoogleAuthService solicita access_type=offline, salva refresh_token e renova silenciosamente', async () => {
  const missing = await authenticateWithGoogleDrive('');
  assert.equal(missing.ok, false);

  // 1. Web sem clientSecret: token grant + renovação silenciosa prompt=none
  setMockPlatform('web');
  const webRes = await authenticateWithGoogleDrive('client-id-web.apps.googleusercontent.com');
  assert.equal(webRes.ok, true);
  assert.equal(webRes.accessToken, 'mock_google_oauth_token_123');
  assert.ok(webRes.expiresAt && webRes.expiresAt > Date.now());

  // 2. Android PKCE: usa redirect URI de barra única (:/oauthredirect), solicita access_type=offline e recebe refresh_token permanente
  setMockPlatform('android');
  assert.equal(getGoogleRedirectUri(), 'com.katalogo.app:/oauthredirect');
  const androidRes = await authenticateWithGoogleDrive('client-id-android.apps.googleusercontent.com');
  assert.equal(androidRes.ok, true);
  assert.equal(androidRes.accessToken, 'mock_google_pkce_token_456');
  assert.equal(androidRes.refreshToken, 'mock_google_refresh_token_permanent');
  const androidAuthCall = mockAuthSessionCalls.find(
    (c) => c.kind === 'auth_request' && c.config.clientId === 'client-id-android.apps.googleusercontent.com'
  );
  assert.equal(androidAuthCall?.config.extraParams?.access_type, 'offline');
  assert.equal(androidAuthCall?.config.extraParams?.prompt, 'consent');

  // 3. Renovação proativa: token perto de expirar dispara refreshAsync e preserva o refreshToken
  const now = Date.now();
  assert.equal(
    isGoogleAccessTokenFresh({ accessToken: 'tok', expiresAt: now + TOKEN_REFRESH_MARGIN_MS + 60_000 }, now),
    true
  );
  assert.equal(
    isGoogleAccessTokenFresh({ accessToken: 'tok', expiresAt: now + 30_000 }, now),
    false
  );

  const renewed = await ensureValidGoogleAccessToken({
    session: {
      accessToken: 'expired_token',
      refreshToken: 'mock_google_refresh_token_permanent',
      expiresAt: now - 10_000,
    },
    clientId: 'client-id-android.apps.googleusercontent.com',
    nowMs: now,
  });
  assert.equal(renewed.ok, true);
  assert.equal(renewed.refreshed, true);
  assert.equal(renewed.accessToken, 'mock_google_refreshed_token_789');
  assert.equal(renewed.session.refreshToken, 'mock_google_refresh_token_permanent');

  // 4. Web sem refreshToken tenta renovação silenciosa via prompt=none + login_hint
  setMockPlatform('web');
  const webSilent = await ensureValidGoogleAccessToken({
    session: {
      accessToken: 'old_web_token',
      expiresAt: now - 5_000,
      userEmail: 'colecionador@gmail.com',
    },
    clientId: 'client-id-web.apps.googleusercontent.com',
    nowMs: now,
  });
  assert.equal(webSilent.ok, true);
  assert.equal(webSilent.refreshed, true);
  const silentCall = mockAuthSessionCalls.find(
    (c) => c.kind === 'auth_request' && c.config.extraParams?.prompt === 'none'
  );
  assert.equal(silentCall?.config.extraParams?.login_hint, 'colecionador@gmail.com');
});

test('GoogleDriveSyncService executa upload e download incremental de fotos SHA-256', async () => {
  const localPayload = GoogleDriveSyncService.buildBackupPayload({
    collections: [makeCollection()],
    customTemplates: [],
    items: [makeItem('item_local', 'Mango Loco', 'sha_local_up')],
    tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
  });

  const remotePayload: KatalogoBackupPayload = GoogleDriveSyncService.buildBackupPayload({
    collections: [makeCollection()],
    customTemplates: [],
    items: [makeItem('item_remote', 'Pacific Punch', 'sha_remote_down', 'drive_photo_99')],
    tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
  });

  const originalFetch = globalThis.fetch;
  let uploadedMetadata = false;

  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (url.includes('Katalogo_Backup') && !url.includes('photos')) {
      return new Response(JSON.stringify({ files: [{ id: 'folder_root' }] }), { status: 200 });
    }
    if (url.includes('photos') && url.includes('mimeType')) {
      return new Response(JSON.stringify({ files: [{ id: 'folder_photos' }] }), { status: 200 });
    }
    if (url.includes('katalogo_metadata_v1.json')) {
      return new Response(JSON.stringify({ files: [{ id: 'meta_file_1' }] }), { status: 200 });
    }
    if (url.includes('/files/meta_file_1?alt=media')) {
      return new Response(JSON.stringify(remotePayload), { status: 200 });
    }
    if (url.includes('upload/drive/v3/files') && (init?.method === 'PATCH' || init?.method === 'POST')) {
      uploadedMetadata = true;
      return new Response(JSON.stringify({ id: 'meta_file_1' }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  }) as typeof fetch;

  try {
    const summary = await GoogleDriveSyncService.syncWithGoogleDrive(
      'fake-token',
      localPayload,
      {
        uploadPhotoFn: async (sha) => (sha === 'sha_local_up' ? 'drive_uploaded_77' : null),
        downloadPhotoFn: async (entry) =>
          storeRestoredMediaBase64(entry.sha256, Buffer.from('jpg-bytes').toString('base64'), {
            driveFileId: entry.driveFileId,
          }),
      }
    );

    assert.equal(summary.ok, true);
    assert.equal(summary.uploadedPhotosCount, 1);
    assert.equal(summary.downloadedPhotosCount, 1);
    assert.equal(uploadedMetadata, true);

    const mergedItems = summary.mergeResult?.merged.items || [];
    assert.equal(mergedItems.length, 2);
    const localAfter = mergedItems.find((i) => i.id === 'item_local');
    assert.equal(localAfter?.media[0].driveFileId, 'drive_uploaded_77');
    const remoteAfter = mergedItems.find((i) => i.id === 'item_remote');
    assert.ok(remoteAfter?.media[0].uri.startsWith('idb://full/'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SupabaseSyncService mescla snapshot, envia fotos locais e baixa fotos remotas', async () => {
  setMockPlatform('web');
  const localImg = await processAndStoreImage('data:image/jpeg;base64,localphoto');

  const localPayload = GoogleDriveSyncService.buildBackupPayload({
    collections: [makeCollection()],
    customTemplates: [],
    items: [
      {
        ...makeItem('item_supa_local', 'Ultra Paradise', localImg.asset.sha256),
        media: [localImg.asset],
      },
    ],
    tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
  });

  const remotePayload = GoogleDriveSyncService.buildBackupPayload({
    collections: [makeCollection()],
    customTemplates: [],
    items: [makeItem('item_supa_remote', 'Pipeline Punch', 'sha_supa_remote', 'supabase://katalogo-photos/col/sha_supa_remote.jpg')],
    tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
  });

  const uploadedPaths: string[] = [];
  let upsertedPayload: KatalogoBackupPayload | null = null;

  const fakeClient: MinimalSupabaseClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { payload: remotePayload }, error: null }),
        }),
      }),
      upsert: async (row) => {
        upsertedPayload = row.payload as KatalogoBackupPayload;
        return { error: null };
      },
    }),
    storage: {
      from: () => ({
        upload: async (storagePath) => {
          uploadedPaths.push(storagePath);
          return { error: null };
        },
        download: async () => ({
          data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
          error: null,
        }),
      }),
    },
  };

  const res = await SupabaseSyncService.syncWithSupabase(
    {
      url: 'https://demo.supabase.co',
      anonKey: 'anon-demo-key',
      tableName: 'katalogo_backups',
      bucketName: 'katalogo-photos',
      syncKey: 'collector_test',
    },
    localPayload,
    {
      createSupabaseClient: () => fakeClient,
    }
  );

  assert.equal(res.ok, true);
  assert.equal(res.uploadedPhotosCount, 1);
  assert.equal(res.downloadedPhotosCount, 1);
  assert.equal(uploadedPaths.length, 1);
  assert.ok(uploadedPaths[0].startsWith('collector_test/'));
  assert.equal((upsertedPayload as KatalogoBackupPayload | null)?.items.length, 2);
});
