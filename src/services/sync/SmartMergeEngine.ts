import {
  CatalogItem,
  Collection,
  CollectionTemplate,
} from '../../types/collection';
import {
  KatalogoBackupPayload,
  MediaManifestEntry,
  SmartMergeResult,
  TombstoneRegistry,
} from './types';

function parseIsoMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function mergeIdLists(a: string[] = [], b: string[] = []): string[] {
  return Array.from(new Set([...a, ...b].filter(Boolean)));
}

/**
 * Constrói o manifesto de mídia indexado por SHA-256 a partir dos itens locais.
 */
export function buildMediaManifestFromItems(
  items: CatalogItem[]
): Record<string, MediaManifestEntry> {
  const manifest: Record<string, MediaManifestEntry> = {};
  for (const item of items) {
    for (const asset of item.media || []) {
      if (!asset.sha256) continue;
      const existing = manifest[asset.sha256];
      if (!existing || (asset.driveFileId && !existing.driveFileId)) {
        manifest[asset.sha256] = {
          sha256: asset.sha256,
          mimeType: asset.mimeType || 'image/jpeg',
          byteSize: asset.byteSize,
          driveFileId: asset.driveFileId || existing?.driveFileId,
          updatedAt: asset.createdAt || item.updatedAt,
        };
      }
    }
  }
  return manifest;
}

/**
 * Motor determinístico de mesclagem Offline-First para o Katalogo:
 * - Last-Write-Wins via timestamp ISO (`updatedAt`)
 * - Tombstones imutáveis (`deletedItemIds`, `deletedCollectionIds`) impedindo ressurreição de itens apagados
 * - Diff incremental do manifesto de fotos por SHA-256 para evitar re-upload de 170+ fotos já sincronizadas
 */
export class SmartMergeEngine {
  public static merge(
    local: KatalogoBackupPayload,
    remote: KatalogoBackupPayload
  ): SmartMergeResult {
    let hasLocalChangesToApply = false;
    let hasRemoteChangesToUpload = false;
    let conflictsResolved = 0;

    // 1. União de Tombstones
    const mergedTombstones: TombstoneRegistry = {
      deletedCollectionIds: mergeIdLists(
        local.tombstones?.deletedCollectionIds,
        remote.tombstones?.deletedCollectionIds
      ),
      deletedItemIds: mergeIdLists(
        local.tombstones?.deletedItemIds,
        remote.tombstones?.deletedItemIds
      ),
      deletedTemplateIds: mergeIdLists(
        local.tombstones?.deletedTemplateIds,
        remote.tombstones?.deletedTemplateIds
      ),
    };

    if (
      mergedTombstones.deletedCollectionIds.length >
        (local.tombstones?.deletedCollectionIds?.length || 0) ||
      mergedTombstones.deletedItemIds.length >
        (local.tombstones?.deletedItemIds?.length || 0)
    ) {
      hasLocalChangesToApply = true;
    }
    if (
      mergedTombstones.deletedCollectionIds.length >
        (remote.tombstones?.deletedCollectionIds?.length || 0) ||
      mergedTombstones.deletedItemIds.length >
        (remote.tombstones?.deletedItemIds?.length || 0)
    ) {
      hasRemoteChangesToUpload = true;
    }

    const deletedColsSet = new Set(mergedTombstones.deletedCollectionIds);
    const deletedItemsSet = new Set(mergedTombstones.deletedItemIds);
    const deletedTemplatesSet = new Set(mergedTombstones.deletedTemplateIds);

    // 2. Mesclagem de Templates Customizados
    const templateMap = new Map<string, CollectionTemplate>();
    for (const tpl of local.customTemplates || []) {
      if (!deletedTemplatesSet.has(tpl.id)) templateMap.set(tpl.id, tpl);
    }
    for (const tpl of remote.customTemplates || []) {
      if (deletedTemplatesSet.has(tpl.id)) continue;
      if (!templateMap.has(tpl.id)) {
        templateMap.set(tpl.id, tpl);
        hasLocalChangesToApply = true;
      }
    }
    for (const tpl of local.customTemplates || []) {
      if (!deletedTemplatesSet.has(tpl.id) && !(remote.customTemplates || []).some((r) => r.id === tpl.id)) {
        hasRemoteChangesToUpload = true;
      }
    }

    // 3. Mesclagem de Coleções (LWW + tombstones)
    const localCols = local.collections || [];
    const remoteCols = remote.collections || [];
    const colIds = new Set([...localCols.map((c) => c.id), ...remoteCols.map((c) => c.id)]);
    const mergedCollections: Collection[] = [];

    for (const id of colIds) {
      if (deletedColsSet.has(id)) {
        if (localCols.some((c) => c.id === id)) hasLocalChangesToApply = true;
        if (remoteCols.some((c) => c.id === id)) hasRemoteChangesToUpload = true;
        continue;
      }
      const loc = localCols.find((c) => c.id === id);
      const rem = remoteCols.find((c) => c.id === id);

      if (loc && rem) {
        const locTime = parseIsoMs(loc.updatedAt);
        const remTime = parseIsoMs(rem.updatedAt);
        if (remTime > locTime) {
          mergedCollections.push(rem);
          hasLocalChangesToApply = true;
          conflictsResolved++;
        } else if (locTime > remTime) {
          mergedCollections.push(loc);
          hasRemoteChangesToUpload = true;
          conflictsResolved++;
        } else {
          mergedCollections.push(loc);
        }
      } else if (loc) {
        mergedCollections.push(loc);
        hasRemoteChangesToUpload = true;
      } else if (rem) {
        mergedCollections.push(rem);
        hasLocalChangesToApply = true;
      }
    }

    // 4. Mesclagem de Itens (LWW + tombstones + coleção não deletada)
    const localItems = local.items || [];
    const remoteItems = remote.items || [];
    const allItemIds = new Set([
      ...localItems.map((i) => i.id),
      ...remoteItems.map((i) => i.id),
    ]);
    const mergedItems: CatalogItem[] = [];

    for (const id of allItemIds) {
      const loc = localItems.find((i) => i.id === id);
      const rem = remoteItems.find((i) => i.id === id);
      const colId = loc?.collectionId || rem?.collectionId;

      if (deletedItemsSet.has(id) || (colId && deletedColsSet.has(colId))) {
        if (loc) hasLocalChangesToApply = true;
        if (rem) hasRemoteChangesToUpload = true;
        continue;
      }

      if (loc && rem) {
        const locTime = parseIsoMs(loc.updatedAt);
        const remTime = parseIsoMs(rem.updatedAt);
        if (remTime > locTime) {
          // Preserva driveFileId se já existia no local/remoto
          const mergedMedia = rem.media.map((m) => {
            const locMatch = loc.media.find((lm) => lm.sha256 === m.sha256);
            return m.driveFileId || !locMatch?.driveFileId
              ? m
              : { ...m, driveFileId: locMatch.driveFileId };
          });
          mergedItems.push({ ...rem, media: mergedMedia });
          hasLocalChangesToApply = true;
          conflictsResolved++;
        } else if (locTime > remTime) {
          const mergedMedia = loc.media.map((m) => {
            const remMatch = rem.media.find((rm) => rm.sha256 === m.sha256);
            return m.driveFileId || !remMatch?.driveFileId
              ? m
              : { ...m, driveFileId: remMatch.driveFileId };
          });
          mergedItems.push({ ...loc, media: mergedMedia });
          hasRemoteChangesToUpload = true;
          conflictsResolved++;
        } else {
          mergedItems.push(loc);
        }
      } else if (loc) {
        mergedItems.push(loc);
        hasRemoteChangesToUpload = true;
      } else if (rem) {
        mergedItems.push(rem);
        hasLocalChangesToApply = true;
      }
    }

    // 5. Manifesto Incremental de Fotos por SHA-256
    const localManifest = {
      ...buildMediaManifestFromItems(localItems),
      ...(local.mediaManifest || {}),
    };
    const remoteManifest = {
      ...buildMediaManifestFromItems(remoteItems),
      ...(remote.mediaManifest || {}),
    };

    const mergedMediaManifest: Record<string, MediaManifestEntry> = {};
    const activeHashes = new Set<string>();
    for (const item of mergedItems) {
      for (const asset of item.media || []) {
        if (asset.sha256) activeHashes.add(asset.sha256);
      }
    }

    const photosToUpload: string[] = [];
    const photosToDownload: MediaManifestEntry[] = [];

    for (const sha256 of activeHashes) {
      const locEntry = localManifest[sha256];
      const remEntry = remoteManifest[sha256];

      if (locEntry && !remEntry?.driveFileId) {
        photosToUpload.push(sha256);
      } else if (!locEntry && remEntry) {
        photosToDownload.push(remEntry);
      }

      if (locEntry || remEntry) {
        mergedMediaManifest[sha256] = {
          ...(locEntry || remEntry!),
          driveFileId: remEntry?.driveFileId || locEntry?.driveFileId,
        };
      }
    }

    return {
      merged: {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        collections: mergedCollections,
        customTemplates: Array.from(templateMap.values()),
        items: mergedItems,
        tombstones: mergedTombstones,
        mediaManifest: mergedMediaManifest,
      },
      hasLocalChangesToApply,
      hasRemoteChangesToUpload,
      conflictsResolved,
      photosToUpload,
      photosToDownload,
    };
  }
}
