import {
  CatalogItem,
  Collection,
  CollectionStats,
  CollectionTemplate,
  FacetFilterState,
  FacetedQueryResult,
} from '../types/collection';
import { TombstoneRegistry } from '../services/sync/types';

export interface IDataRepository {
  initialize(): Promise<void>;

  // Coleções & Templates
  listCollections(): Promise<Collection[]>;
  getActiveCollectionId(): Promise<string>;
  setActiveCollectionId(collectionId: string): Promise<void>;
  saveCollection(collection: Collection): Promise<Collection>;
  deleteCollection(collectionId: string): Promise<void>;

  listCustomTemplates(): Promise<CollectionTemplate[]>;
  saveCustomTemplate(template: CollectionTemplate): Promise<CollectionTemplate>;

  // Itens de Catálogo
  listAllItems(): Promise<CatalogItem[]>;
  listItemsByCollection(collectionId: string): Promise<CatalogItem[]>;
  getItemById(itemId: string): Promise<CatalogItem | null>;
  upsertItem(item: CatalogItem): Promise<CatalogItem>;
  bulkUpsertItems(items: CatalogItem[]): Promise<CatalogItem[]>;
  deleteItem(itemId: string): Promise<void>;

  // Consultas Offline-First & Estatísticas
  queryFacetedItems(
    collectionId: string,
    searchQuery: string,
    filters: FacetFilterState,
    template: CollectionTemplate
  ): Promise<FacetedQueryResult>;
  computeCollectionStats(
    collectionId: string,
    template: CollectionTemplate
  ): Promise<CollectionStats>;

  // Tombstones & Backup
  getTombstones(): Promise<TombstoneRegistry>;
  applyMergedSnapshot(params: {
    collections: Collection[];
    customTemplates: CollectionTemplate[];
    items: CatalogItem[];
    tombstones: TombstoneRegistry;
  }): Promise<void>;
  clearAllLocalData(): Promise<void>;
}
