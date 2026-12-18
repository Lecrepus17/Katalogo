import { createClient } from '@supabase/supabase-js';
import { ItemMediaAsset } from '../../types/collection';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../../utils/binary';
import {
  readStoredMediaBase64,
  storeRestoredMediaBase64,
} from '../media/ImageStorageService';
import { SmartMergeEngine } from './SmartMergeEngine';
import { KatalogoBackupPayload, MediaManifestEntry, SmartMergeResult } from './types';

export interface SupabaseSyncConfig {
  url: string;
  anonKey: string;
  tableName: string;
  bucketName: string;
  syncKey: string;
}

export const DEFAULT_SUPABASE_SYNC_CONFIG: SupabaseSyncConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
  tableName: 'katalogo_backups',
  bucketName: 'katalogo-photos',
  syncKey: 'default_collector',
};

export interface SupabaseSyncSummary {
  ok: boolean;
  message: string;
  mergeResult?: SmartMergeResult;
  uploadedPhotosCount: number;
  downloadedPhotosCount: number;
}

export interface MinimalSupabaseClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{ data: { payload?: KatalogoBackupPayload } | null; error: { message: string } | null }>;
      };
    };
    upsert: (
      row: Record<string, unknown>,
      options?: { onConflict?: string }
    ) => Promise<{ error: { message: string } | null }>;
  };
  storage: {
    from: (bucket: string) => {
      upload: (
        path: string,
        data: Uint8Array,
        options?: { contentType?: string; upsert?: boolean }
      ) => Promise<{ error: { message: string } | null }>;
      download: (path: string) => Promise<{ data: Blob | ArrayBuffer | Uint8Array | null; error: { message: string } | null }>;
    };
  };
}

export interface SupabaseSyncDependencies {
  createSupabaseClient?: (url: string, anonKey: string) => MinimalSupabaseClient;
  readLocalPhotoBase64?: (asset: ItemMediaAsset) => Promise<string | null>;
  restorePhotoBase64?: (
    sha256: string,
    base64: string,
    options?: { mimeType?: string; driveFileId?: string }
  ) => Promise<ItemMediaAsset>;
}

async function blobOrBufferToUint8Array(data: Blob | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (typeof (data as Blob).arrayBuffer === 'function') {
    const ab = await (data as Blob).arrayBuffer();
    return new Uint8Array(ab);
  }
  return new Uint8Array(0);
}

/**
 * Serviço opcional de sincronização em nuvem via Supabase (Postgres JSONB + Storage Bucket de fotos SHA-256).
 * Usa o mesmo SmartMergeEngine determinístico para evitar conflitos e ressurreição de itens apagados.
 */
export class SupabaseSyncService {
  private static createDefaultClient(url: string, anonKey: string): MinimalSupabaseClient {
    return createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }) as unknown as MinimalSupabaseClient;
  }

  public static async syncWithSupabase(
    config: SupabaseSyncConfig,
    localPayload: KatalogoBackupPayload,
    deps?: SupabaseSyncDependencies
  ): Promise<SupabaseSyncSummary> {
    const url = config.url.trim();
    const anonKey = config.anonKey.trim();
    const tableName = config.tableName.trim() || 'katalogo_backups';
    const bucketName = config.bucketName.trim() || 'katalogo-photos';
    const syncKey = config.syncKey.trim() || 'default_collector';

    if (!url || !anonKey) {
      return {
        ok: false,
        message: 'Informe a URL e a Anon Key do projeto Supabase antes de sincronizar.',
        uploadedPhotosCount: 0,
        downloadedPhotosCount: 0,
      };
    }

    const client = (deps?.createSupabaseClient || this.createDefaultClient)(url, anonKey);
    const readPhoto = deps?.readLocalPhotoBase64 || readStoredMediaBase64;
    const restorePhoto = deps?.restorePhotoBase64 || storeRestoredMediaBase64;

    // 1. Busca snapshot remoto
    const { data: remoteRow, error: fetchError } = await client
      .from(tableName)
      .select('payload')
      .eq('sync_key', syncKey)
      .maybeSingle();

    if (fetchError) {
      return {
        ok: false,
        message: `Erro ao consultar tabela "${tableName}" no Supabase: ${fetchError.message}`,
        uploadedPhotosCount: 0,
        downloadedPhotosCount: 0,
      };
    }

    const remotePayload = remoteRow?.payload || {
      schemaVersion: 1 as const,
      exportedAt: '',
      collections: [],
      customTemplates: [],
      items: [],
      tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
      mediaManifest: {},
    };

    const mergeResult = SmartMergeEngine.merge(localPayload, remotePayload);

    // Mapa local de assets por sha256 para leitura
    const localAssetsByHash = new Map<string, ItemMediaAsset>();
    for (const item of localPayload.items) {
      for (const asset of item.media || []) {
        if (asset.sha256 && !localAssetsByHash.has(asset.sha256)) {
          localAssetsByHash.set(asset.sha256, asset);
        }
      }
    }

    // 2. Upload incremental de fotos ausentes na nuvem
    let uploadedPhotosCount = 0;
    const uploadedStorageIds = new Map<string, string>();
    const storageWarnings: string[] = [];

    for (const sha256 of mergeResult.photosToUpload) {
      const localAsset = localAssetsByHash.get(sha256);
      if (!localAsset) continue;
      const b64 = await readPhoto(localAsset);
      if (!b64) continue;

      const bytes = base64ToUint8Array(b64);
      const storagePath = `${syncKey}/${sha256}.jpg`;
      const { error: upErr } = await client.storage.from(bucketName).upload(storagePath, bytes, {
        contentType: localAsset.mimeType || 'image/jpeg',
        upsert: true,
      });

      if (upErr) {
        storageWarnings.push(upErr.message);
      } else {
        const cloudRef = `supabase://${bucketName}/${storagePath}`;
        uploadedStorageIds.set(sha256, cloudRef);
        if (mergeResult.merged.mediaManifest[sha256]) {
          mergeResult.merged.mediaManifest[sha256].driveFileId = cloudRef;
        }
        uploadedPhotosCount++;
      }
    }

    // 3. Download incremental de fotos presentes no remoto mas ausentes localmente
    let downloadedPhotosCount = 0;
    const restoredAssetsByHash = new Map<string, ItemMediaAsset>();

    for (const entry of mergeResult.photosToDownload as MediaManifestEntry[]) {
      const storagePath = `${syncKey}/${entry.sha256}.jpg`;
      const { data: downloadedData, error: dlErr } = await client.storage
        .from(bucketName)
        .download(storagePath);

      if (dlErr || !downloadedData) {
        if (dlErr) storageWarnings.push(dlErr.message);
        continue;
      }

      const bytes = await blobOrBufferToUint8Array(downloadedData);
      if (bytes.length === 0) continue;

      const restored = await restorePhoto(entry.sha256, uint8ArrayToBase64(bytes), {
        mimeType: entry.mimeType || 'image/jpeg',
        driveFileId: entry.driveFileId || `supabase://${bucketName}/${storagePath}`,
      });
      restoredAssetsByHash.set(entry.sha256, restored);
      downloadedPhotosCount++;
    }

    // Propaga referências e URIs locais para os itens mesclados
    if (uploadedStorageIds.size > 0 || restoredAssetsByHash.size > 0) {
      mergeResult.merged.items = mergeResult.merged.items.map((item) => ({
        ...item,
        media: (item.media || []).map((asset) => {
          const cloudRef = uploadedStorageIds.get(asset.sha256);
          const restored = restoredAssetsByHash.get(asset.sha256);
          return {
            ...asset,
            ...(cloudRef ? { driveFileId: cloudRef } : {}),
            ...(restored
              ? {
                  uri: restored.uri,
                  thumbnailUri: restored.thumbnailUri,
                  byteSize: restored.byteSize ?? asset.byteSize,
                }
              : {}),
          };
        }),
      }));
      mergeResult.hasLocalChangesToApply = true;
    }

    // 4. Persiste snapshot mesclado no Supabase
    if (mergeResult.hasRemoteChangesToUpload || !remoteRow || uploadedPhotosCount > 0) {
      const { error: upsertErr } = await client.from(tableName).upsert(
        {
          sync_key: syncKey,
          payload: mergeResult.merged,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'sync_key' }
      );

      if (upsertErr) {
        return {
          ok: false,
          message: `Erro ao gravar snapshot no Supabase: ${upsertErr.message}`,
          uploadedPhotosCount,
          downloadedPhotosCount,
        };
      }
    }

    const warningNote =
      storageWarnings.length > 0
        ? ` (aviso de storage: ${storageWarnings[0]})`
        : '';

    return {
      ok: true,
      message: `Supabase sincronizado (${mergeResult.merged.items.length} itens • ${uploadedPhotosCount} foto(s) enviada(s) • ${downloadedPhotosCount} baixada(s))${warningNote}.`,
      mergeResult,
      uploadedPhotosCount,
      downloadedPhotosCount,
    };
  }
}
