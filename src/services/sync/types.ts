import {
  CatalogItem,
  Collection,
  CollectionTemplate,
} from '../../types/collection';

export interface TombstoneRegistry {
  deletedCollectionIds: string[];
  deletedItemIds: string[];
  deletedTemplateIds: string[];
}

export interface MediaManifestEntry {
  sha256: string;
  mimeType: string;
  byteSize?: number;
  driveFileId?: string;
  updatedAt: string;
}

export interface KatalogoBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  deviceLabel?: string;
  collections: Collection[];
  customTemplates: CollectionTemplate[];
  items: CatalogItem[];
  tombstones: TombstoneRegistry;
  mediaManifest: Record<string, MediaManifestEntry>;
}

export interface SmartMergeResult {
  merged: KatalogoBackupPayload;
  hasLocalChangesToApply: boolean;
  hasRemoteChangesToUpload: boolean;
  conflictsResolved: number;
  /** Hashes SHA-256 existentes localmente mas ausentes no manifesto remoto */
  photosToUpload: string[];
  /** Entradas presentes no remoto mas ausentes localmente */
  photosToDownload: MediaManifestEntry[];
}
