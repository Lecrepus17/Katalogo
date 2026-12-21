import { ItemMediaAsset } from '../../types/collection';
import { uint8ArrayToBase64 } from '../../utils/binary';
import { KatalogoBackupPayload, MediaManifestEntry, SmartMergeResult } from './types';
import { SmartMergeEngine, buildMediaManifestFromItems } from './SmartMergeEngine';

export const DRIVE_FOLDER_NAME = 'Katalogo_Backup';
export const DRIVE_PHOTOS_SUBFOLDER_NAME = 'photos';
export const DRIVE_METADATA_FILENAME = 'katalogo_metadata_v1.json';
const DRIVE_API_FILES = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_FILES = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveSyncSummary {
  ok: boolean;
  message: string;
  mergeResult?: SmartMergeResult;
  uploadedPhotosCount: number;
  downloadedPhotosCount: number;
}

export interface DrivePhotoSyncCallbacks {
  uploadPhotoFn?: (sha256: string, photosFolderId: string) => Promise<string | null>;
  downloadPhotoFn?: (
    entry: MediaManifestEntry,
    photosFolderId: string
  ) => Promise<ItemMediaAsset | null>;
}

/**
 * Serviço desacoplado de sincronização com a pasta dedicada do Katalogo no Google Drive.
 * Opera 100% sobre REST API v3 usando Bearer Token OAuth fornecido pelo usuário/sessão,
 * sincronizando metadados (SmartMergeEngine) e fotos incrementais por SHA-256 sem apagar dados em caso de falha.
 */
export class GoogleDriveSyncService {
  public static buildBackupPayload(params: {
    collections: KatalogoBackupPayload['collections'];
    customTemplates: KatalogoBackupPayload['customTemplates'];
    items: KatalogoBackupPayload['items'];
    tombstones: KatalogoBackupPayload['tombstones'];
    deviceLabel?: string;
  }): KatalogoBackupPayload {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      deviceLabel: params.deviceLabel,
      collections: params.collections,
      customTemplates: params.customTemplates,
      items: params.items,
      tombstones: params.tombstones,
      mediaManifest: buildMediaManifestFromItems(params.items),
    };
  }

  public static async ensureAppFolder(accessToken: string): Promise<string> {
    const query = encodeURIComponent(
      `name='${DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const listRes = await fetch(
      `${DRIVE_API_FILES}?q=${query}&fields=files(id,name)&spaces=drive`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!listRes.ok) {
      throw new Error(`Falha ao consultar pasta no Google Drive (${listRes.status}).`);
    }
    const listJson = (await listRes.json()) as { files?: Array<{ id: string; name: string }> };
    if (listJson.files && listJson.files.length > 0) {
      return listJson.files[0].id;
    }

    const createRes = await fetch(DRIVE_API_FILES, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
    if (!createRes.ok) {
      throw new Error(`Falha ao criar pasta Katalogo_Backup (${createRes.status}).`);
    }
    const created = (await createRes.json()) as { id: string };
    return created.id;
  }

  public static async ensurePhotosSubfolder(
    accessToken: string,
    parentFolderId: string
  ): Promise<string> {
    const query = encodeURIComponent(
      `name='${DRIVE_PHOTOS_SUBFOLDER_NAME}' and '${parentFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const listRes = await fetch(`${DRIVE_API_FILES}?q=${query}&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!listRes.ok) {
      throw new Error(`Falha ao consultar subpasta de fotos no Drive (${listRes.status}).`);
    }
    const listJson = (await listRes.json()) as { files?: Array<{ id: string }> };
    if (listJson.files && listJson.files.length > 0) {
      return listJson.files[0].id;
    }

    const createRes = await fetch(DRIVE_API_FILES, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: DRIVE_PHOTOS_SUBFOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentFolderId],
      }),
    });
    if (!createRes.ok) {
      throw new Error(`Falha ao criar subpasta photos no Drive (${createRes.status}).`);
    }
    const created = (await createRes.json()) as { id: string };
    return created.id;
  }

  public static async uploadPhotoBase64(
    accessToken: string,
    photosFolderId: string,
    sha256: string,
    base64Data: string,
    mimeType = 'image/jpeg'
  ): Promise<string> {
    const cleanB64 = base64Data
      .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
      .replace(/[\r\n\s]+/g, '');
    const fileName = `${sha256}.jpg`;

    // Evita duplicação caso o arquivo já exista na pasta photos do Drive
    const checkQuery = encodeURIComponent(
      `name='${fileName}' and '${photosFolderId}' in parents and trashed=false`
    );
    const checkRes = await fetch(`${DRIVE_API_FILES}?q=${checkQuery}&fields=files(id)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (checkRes.ok) {
      const checkJson = (await checkRes.json()) as { files?: Array<{ id: string }> };
      if (checkJson.files?.[0]?.id) {
        return checkJson.files[0].id;
      }
    }

    const boundary = 'katalogo_photo_boundary_9a3c1d';
    const metadata = {
      name: fileName,
      parents: [photosFolderId],
      mimeType,
    };

    const body =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType}\r\n` +
      `Content-Transfer-Encoding: base64\r\n\r\n` +
      `${cleanB64}\r\n` +
      `--${boundary}--`;

    const uploadRes = await fetch(`${DRIVE_UPLOAD_FILES}?uploadType=multipart`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!uploadRes.ok) {
      throw new Error(`Erro ao enviar foto ${sha256.slice(0, 8)} para o Drive (${uploadRes.status}).`);
    }
    const uploaded = (await uploadRes.json()) as { id: string };
    return uploaded.id;
  }

  public static async downloadPhotoBase64(
    accessToken: string,
    driveFileId: string
  ): Promise<string> {
    const res = await fetch(`${DRIVE_API_FILES}/${driveFileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Erro ao baixar foto do Drive (${res.status}).`);
    }
    const arrayBuffer = await res.arrayBuffer();
    return uint8ArrayToBase64(new Uint8Array(arrayBuffer));
  }

  public static async fetchRemoteMetadata(
    accessToken: string,
    folderId: string
  ): Promise<{ fileId: string | null; payload: KatalogoBackupPayload | null }> {
    const query = encodeURIComponent(
      `name='${DRIVE_METADATA_FILENAME}' and '${folderId}' in parents and trashed=false`
    );
    const res = await fetch(`${DRIVE_API_FILES}?q=${query}&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Erro ao listar metadados no Drive (${res.status}).`);
    }
    const json = (await res.json()) as { files?: Array<{ id: string }> };
    const fileId = json.files?.[0]?.id || null;
    if (!fileId) return { fileId: null, payload: null };

    const downloadRes = await fetch(`${DRIVE_API_FILES}/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!downloadRes.ok) {
      throw new Error(`Erro ao baixar metadados do Drive (${downloadRes.status}).`);
    }
    const payload = (await downloadRes.json()) as KatalogoBackupPayload;
    return { fileId, payload };
  }

  public static async uploadRemoteMetadata(
    accessToken: string,
    folderId: string,
    existingFileId: string | null,
    payload: KatalogoBackupPayload
  ): Promise<string> {
    const boundary = 'katalogo_boundary_7f9b2e';
    const metadata = existingFileId
      ? { name: DRIVE_METADATA_FILENAME }
      : { name: DRIVE_METADATA_FILENAME, parents: [folderId] };

    const body =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(payload)}\r\n` +
      `--${boundary}--`;

    const url = existingFileId
      ? `${DRIVE_UPLOAD_FILES}/${existingFileId}?uploadType=multipart`
      : `${DRIVE_UPLOAD_FILES}?uploadType=multipart`;

    const res = await fetch(url, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!res.ok) {
      throw new Error(`Erro ao salvar metadados no Google Drive (${res.status}).`);
    }
    const updated = (await res.json()) as { id: string };
    return updated.id;
  }

  /**
   * Executa sincronização completa de metadados com SmartMergeEngine e transfere incrementalmente
   * as fotos SHA-256 faltantes (upload e download) na subpasta `Katalogo_Backup/photos`.
   */
  public static async syncWithGoogleDrive(
    accessToken: string,
    localPayload: KatalogoBackupPayload,
    callbacksOrUploadFn?:
      | DrivePhotoSyncCallbacks
      | ((sha256: string, folderId: string) => Promise<string | null>)
  ): Promise<DriveSyncSummary> {
    if (!accessToken.trim()) {
      return {
        ok: false,
        message: 'Conecte sua conta Google ou informe um token OAuth válido antes de sincronizar.',
        uploadedPhotosCount: 0,
        downloadedPhotosCount: 0,
      };
    }

    const callbacks: DrivePhotoSyncCallbacks =
      typeof callbacksOrUploadFn === 'function'
        ? { uploadPhotoFn: callbacksOrUploadFn }
        : callbacksOrUploadFn || {};

    const folderId = await this.ensureAppFolder(accessToken);
    const { fileId, payload: remotePayload } = await this.fetchRemoteMetadata(
      accessToken,
      folderId
    );

    const mergeResult = remotePayload
      ? SmartMergeEngine.merge(localPayload, remotePayload)
      : SmartMergeEngine.merge(localPayload, {
          schemaVersion: 1,
          exportedAt: '',
          collections: [],
          customTemplates: [],
          items: [],
          tombstones: { deletedCollectionIds: [], deletedItemIds: [], deletedTemplateIds: [] },
          mediaManifest: {},
        });

    const needsPhotosFolder =
      (Boolean(callbacks.uploadPhotoFn) && mergeResult.photosToUpload.length > 0) ||
      (Boolean(callbacks.downloadPhotoFn) && mergeResult.photosToDownload.length > 0);
    const photosFolderId = needsPhotosFolder
      ? await this.ensurePhotosSubfolder(accessToken, folderId)
      : folderId;

    let uploadedPhotosCount = 0;
    const uploadedDriveIds = new Map<string, string>();
    if (callbacks.uploadPhotoFn && mergeResult.photosToUpload.length > 0) {
      for (const sha of mergeResult.photosToUpload) {
        const driveId = await callbacks.uploadPhotoFn(sha, photosFolderId);
        if (driveId) {
          uploadedDriveIds.set(sha, driveId);
          if (mergeResult.merged.mediaManifest[sha]) {
            mergeResult.merged.mediaManifest[sha].driveFileId = driveId;
          }
          uploadedPhotosCount++;
        }
      }
    }

    let downloadedPhotosCount = 0;
    const restoredAssetsByHash = new Map<string, ItemMediaAsset>();
    if (callbacks.downloadPhotoFn && mergeResult.photosToDownload.length > 0) {
      for (const entry of mergeResult.photosToDownload) {
        const restored = await callbacks.downloadPhotoFn(entry, photosFolderId);
        if (restored) {
          restoredAssetsByHash.set(entry.sha256, restored);
          downloadedPhotosCount++;
        }
      }
    }

    // Propaga driveFileId enviado e URIs locais restauradas para os itens mesclados
    if (uploadedDriveIds.size > 0 || restoredAssetsByHash.size > 0) {
      mergeResult.merged.items = mergeResult.merged.items.map((item) => ({
        ...item,
        media: (item.media || []).map((asset) => {
          const newDriveId = uploadedDriveIds.get(asset.sha256);
          const restored = restoredAssetsByHash.get(asset.sha256);
          return {
            ...asset,
            ...(newDriveId ? { driveFileId: newDriveId } : {}),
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

    if (mergeResult.hasRemoteChangesToUpload || !fileId || uploadedPhotosCount > 0) {
      await this.uploadRemoteMetadata(accessToken, folderId, fileId, mergeResult.merged);
    }

    return {
      ok: true,
      message: `Google Drive sincronizado (${mergeResult.merged.items.length} itens • ${uploadedPhotosCount} foto(s) enviada(s) • ${downloadedPhotosCount} baixada(s)).`,
      mergeResult,
      uploadedPhotosCount,
      downloadedPhotosCount,
    };
  }

  /**
   * Exclui permanentemente a pasta `Katalogo_Backup` (incluindo metadados e subpasta `photos`)
   * do Google Drive do usuário. Seguro quando a pasta não existe.
   */
  public static async deleteCloudBackup(
    accessToken: string
  ): Promise<{ ok: boolean; deletedCount: number; message: string }> {
    const cleanToken = accessToken.trim();
    if (!cleanToken) {
      return {
        ok: false,
        deletedCount: 0,
        message: 'Conecte sua conta Google antes de excluir o backup remoto.',
      };
    }

    const query = encodeURIComponent(
      `name='${DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const listRes = await fetch(
      `${DRIVE_API_FILES}?q=${query}&fields=files(id,name)&spaces=drive`,
      {
        headers: { Authorization: `Bearer ${cleanToken}` },
      }
    );
    if (!listRes.ok) {
      throw new Error(`Falha ao localizar pasta Katalogo_Backup (${listRes.status}).`);
    }
    const listJson = (await listRes.json()) as { files?: Array<{ id: string }> };
    const folders = listJson.files || [];
    if (folders.length === 0) {
      return {
        ok: true,
        deletedCount: 0,
        message: 'Nenhum backup encontrado no seu Google Drive.',
      };
    }

    let deletedCount = 0;
    for (const folder of folders) {
      const delRes = await fetch(`${DRIVE_API_FILES}/${folder.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${cleanToken}` },
      });
      if (delRes.ok || delRes.status === 404) {
        deletedCount++;
      } else {
        throw new Error(`Falha ao remover pasta de backup (${delRes.status}).`);
      }
    }

    return {
      ok: true,
      deletedCount,
      message: `Backup remoto excluído do Google Drive (${deletedCount} pasta(s) removida(s)).`,
    };
  }
}
