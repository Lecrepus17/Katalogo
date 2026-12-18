import { CatalogItem, ItemMediaAsset } from '../../types/collection';
import {
  base64ToUint8Array,
  bytesToUtf8,
  uint8ArrayToBase64,
  utf8ToBytes,
} from '../../utils/binary';
import {
  readStoredMediaBase64,
  storeRestoredMediaBase64,
} from '../media/ImageStorageService';
import { DRIVE_METADATA_FILENAME } from './GoogleDriveSyncService';
import { SmartMergeEngine } from './SmartMergeEngine';
import { KatalogoBackupPayload } from './types';
import { createZipArchive, extractZipArchive, ZipEntryInput } from './ZipArchiveUtil';

export interface ZipExportResult {
  bytes: Uint8Array;
  photosIncluded: number;
  itemsCount: number;
}

export interface ZipImportResult {
  merged: KatalogoBackupPayload;
  itemsCount: number;
  collectionsCount: number;
  conflictsResolved: number;
  photosRestored: number;
}

/**
 * Empacota o backup completo (JSON de metadados + fotos binárias SHA-256) em um único arquivo `.zip`.
 */
export async function exportFullZipBackup(
  payload: KatalogoBackupPayload
): Promise<ZipExportResult> {
  const entries: ZipEntryInput[] = [
    {
      name: DRIVE_METADATA_FILENAME,
      data: utf8ToBytes(JSON.stringify(payload, null, 2)),
    },
  ];

  const seenHashes = new Set<string>();
  let photosIncluded = 0;

  for (const item of payload.items) {
    for (const asset of item.media || []) {
      if (!asset.sha256 || seenHashes.has(asset.sha256)) continue;
      seenHashes.add(asset.sha256);

      const base64 = await readStoredMediaBase64(asset);
      if (!base64) continue;

      const bytes = base64ToUint8Array(base64);
      if (bytes.length === 0) continue;

      entries.push({
        name: `photos/${asset.sha256}.jpg`,
        data: bytes,
      });
      photosIncluded++;
    }
  }

  return {
    bytes: createZipArchive(entries),
    photosIncluded,
    itemsCount: payload.items.length,
  };
}

/**
 * Descompacta um arquivo `.zip` do Katalogo, restaura as fotos localmente (Filesystem ou IndexedDB)
 * e mescla os metadados com o acervo local via SmartMergeEngine (sem perder itens locais nem ressuscitar apagados).
 */
export async function importFullZipBackup(
  zipBytes: Uint8Array,
  localPayload: KatalogoBackupPayload
): Promise<ZipImportResult> {
  const entries = extractZipArchive(zipBytes);
  const metadataEntry = entries.find(
    (e) =>
      e.name === DRIVE_METADATA_FILENAME ||
      e.name.endsWith('.json')
  );

  if (!metadataEntry) {
    throw new Error('Backup ZIP inválido: arquivo katalogo_metadata_v1.json não encontrado.');
  }

  const remote = JSON.parse(bytesToUtf8(metadataEntry.data)) as KatalogoBackupPayload;
  if (!remote || !Array.isArray(remote.items) || !Array.isArray(remote.collections)) {
    throw new Error('Metadados dentro do arquivo ZIP são inválidos para o Katalogo.');
  }

  // Restaura todas as fotos incluídas em photos/<sha256>.<ext>
  const restoredByHash = new Map<string, ItemMediaAsset>();
  let photosRestored = 0;

  for (const entry of entries) {
    const match = entry.name.match(/^photos\/([a-f0-9_-]+)\.(jpg|jpeg|png|webp)$/i);
    if (!match) continue;
    const sha256 = match[1];
    const ext = match[2].toLowerCase();
    const mimeType =
      ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    const base64 = uint8ArrayToBase64(entry.data);
    const restoredAsset = await storeRestoredMediaBase64(sha256, base64, { mimeType });
    restoredByHash.set(sha256, restoredAsset);
    photosRestored++;
  }

  // Atualiza URIs locais nos itens remotos antes de mesclar
  const patchedRemoteItems: CatalogItem[] = remote.items.map((item) => ({
    ...item,
    media: (item.media || []).map((asset) => {
      const restored = restoredByHash.get(asset.sha256);
      if (!restored) return asset;
      return {
        ...asset,
        uri: restored.uri,
        thumbnailUri: restored.thumbnailUri,
        byteSize: restored.byteSize ?? asset.byteSize,
      };
    }),
  }));

  const mergeResult = SmartMergeEngine.merge(localPayload, {
    ...remote,
    items: patchedRemoteItems,
  });

  // Garante que qualquer item final com foto restaurada do ZIP aponte para o armazenamento local válido
  const finalItems = mergeResult.merged.items.map((item) => ({
    ...item,
    media: (item.media || []).map((asset) => {
      const restored = restoredByHash.get(asset.sha256);
      if (!restored) return asset;
      return {
        ...asset,
        uri: restored.uri,
        thumbnailUri: restored.thumbnailUri,
      };
    }),
  }));

  const finalMerged: KatalogoBackupPayload = {
    ...mergeResult.merged,
    items: finalItems,
  };

  return {
    merged: finalMerged,
    itemsCount: finalMerged.items.length,
    collectionsCount: finalMerged.collections.length,
    conflictsResolved: mergeResult.conflictsResolved,
    photosRestored,
  };
}
