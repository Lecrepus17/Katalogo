import { KatalogoBackupPayload, SmartMergeResult } from './types';
import { SmartMergeEngine, buildMediaManifestFromItems } from './SmartMergeEngine';

export const DRIVE_FOLDER_NAME = 'Katalogo_Backup';
export const DRIVE_METADATA_FILENAME = 'katalogo_metadata_v1.json';
const DRIVE_API_FILES = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_FILES = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveSyncSummary {
  ok: boolean;
  message: string;
  mergeResult?: SmartMergeResult;
  uploadedPhotosCount: number;
}

/**
 * Serviço desacoplado de sincronização com a pasta dedicada do Katalogo no Google Drive.
 * Opera 100% sobre REST API v3 usando Bearer Token OAuth fornecido pelo usuário/sessão,
 * sem apagar dados em caso de falha de rede.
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
   * Executa sincronização completa de metadados com SmartMergeEngine e retorna resumo incremental de fotos SHA-256.
   */
  public static async syncWithGoogleDrive(
    accessToken: string,
    localPayload: KatalogoBackupPayload,
    uploadPhotoFn?: (sha256: string, folderId: string) => Promise<string | null>
  ): Promise<DriveSyncSummary> {
    if (!accessToken.trim()) {
      return {
        ok: false,
        message: 'Informe um token OAuth válido do Google Drive antes de sincronizar.',
        uploadedPhotosCount: 0,
      };
    }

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

    let uploadedPhotosCount = 0;
    if (uploadPhotoFn && mergeResult.photosToUpload.length > 0) {
      for (const sha of mergeResult.photosToUpload) {
        const driveId = await uploadPhotoFn(sha, folderId);
        if (driveId && mergeResult.merged.mediaManifest[sha]) {
          mergeResult.merged.mediaManifest[sha].driveFileId = driveId;
          uploadedPhotosCount++;
        }
      }
    }

    if (mergeResult.hasRemoteChangesToUpload || !fileId || uploadedPhotosCount > 0) {
      await this.uploadRemoteMetadata(accessToken, folderId, fileId, mergeResult.merged);
    }

    return {
      ok: true,
      message: `Sincronizado com sucesso (${mergeResult.merged.items.length} itens, ${uploadedPhotosCount} foto(s) enviada(s)).`,
      mergeResult,
      uploadedPhotosCount,
    };
  }
}
