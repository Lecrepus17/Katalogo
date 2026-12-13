import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BEVERAGE_CAN_TEMPLATE,
  resolveTemplateById,
} from '../data/presets/collectionPresets';
import {
  CatalogItem,
  Collection,
  CollectionStats,
  CollectionTemplate,
  FacetFilterState,
  FacetOptionCount,
  FacetedQueryResult,
} from '../types/collection';
import { TombstoneRegistry } from '../services/sync/types';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeBarcode,
  normalizeCustomFieldsForTemplate,
  stripAccentsAndNormalize,
} from '../utils/normalization';
import { IDataRepository } from './IDataRepository';

export const STORAGE_KEYS = {
  COLLECTIONS: '@katalogo:collections_v1',
  CUSTOM_TEMPLATES: '@katalogo:custom_templates_v1',
  ITEMS: '@katalogo:items_v1',
  TOMBSTONES: '@katalogo:tombstones_v1',
  ACTIVE_COLLECTION_ID: '@katalogo:active_collection_id_v1',
} as const;

export const DEFAULT_COLLECTION_ID = 'col_default_latinhas';

export function createDefaultCollection(now = new Date().toISOString()): Collection {
  return {
    id: DEFAULT_COLLECTION_ID,
    name: 'Minha Coleção de Latinhas',
    description:
      'Coleção principal de latinhas de bebidas (energéticos, refrigerantes, importadas e edições limitadas).',
    templateId: BEVERAGE_CAN_TEMPLATE.id,
    icon: BEVERAGE_CAN_TEMPLATE.icon,
    accentColor: BEVERAGE_CAN_TEMPLATE.accentColor,
    createdAt: now,
    updatedAt: now,
  };
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class OfflineCollectionRepository implements IDataRepository {
  private initialized = false;
  private collections: Collection[] = [];
  private customTemplates: CollectionTemplate[] = [];
  private items: CatalogItem[] = [];
  private tombstones: TombstoneRegistry = {
    deletedCollectionIds: [],
    deletedItemIds: [],
    deletedTemplateIds: [],
  };
  private activeCollectionId: string = DEFAULT_COLLECTION_ID;

  public async initialize(): Promise<void> {
    if (this.initialized) return;

    const [rawCols, rawTpls, rawItems, rawTombs, rawActiveId] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.COLLECTIONS),
      AsyncStorage.getItem(STORAGE_KEYS.CUSTOM_TEMPLATES),
      AsyncStorage.getItem(STORAGE_KEYS.ITEMS),
      AsyncStorage.getItem(STORAGE_KEYS.TOMBSTONES),
      AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_COLLECTION_ID),
    ]);

    this.collections = safeParseJson<Collection[]>(rawCols, []);
    this.customTemplates = safeParseJson<CollectionTemplate[]>(rawTpls, []);
    this.items = safeParseJson<CatalogItem[]>(rawItems, []);
    this.tombstones = safeParseJson<TombstoneRegistry>(rawTombs, {
      deletedCollectionIds: [],
      deletedItemIds: [],
      deletedTemplateIds: [],
    });

    if (this.collections.length === 0) {
      const seeded = createDefaultCollection();
      this.collections = [seeded];
      this.activeCollectionId = seeded.id;
      await AsyncStorage.setItem(STORAGE_KEYS.COLLECTIONS, JSON.stringify(this.collections));
      await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_COLLECTION_ID, this.activeCollectionId);
    } else {
      const preferredId = rawActiveId || this.collections[0].id;
      const exists = this.collections.some((c) => c.id === preferredId);
      this.activeCollectionId = exists ? preferredId : this.collections[0].id;
    }

    this.initialized = true;
  }

  public resetMemoryCache(): void {
    this.initialized = false;
    this.collections = [];
    this.customTemplates = [];
    this.items = [];
    this.tombstones = {
      deletedCollectionIds: [],
      deletedItemIds: [],
      deletedTemplateIds: [],
    };
    this.activeCollectionId = DEFAULT_COLLECTION_ID;
  }

  private async ensureInit(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }

  private async persistCollections(): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.COLLECTIONS, JSON.stringify(this.collections));
  }

  private async persistCustomTemplates(): Promise<void> {
    await AsyncStorage.setItem(
      STORAGE_KEYS.CUSTOM_TEMPLATES,
      JSON.stringify(this.customTemplates)
    );
  }

  private async persistItems(): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(this.items));
  }

  private async persistTombstones(): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.TOMBSTONES, JSON.stringify(this.tombstones));
  }

  public async listCollections(): Promise<Collection[]> {
    await this.ensureInit();
    return [...this.collections];
  }

  public async getActiveCollectionId(): Promise<string> {
    await this.ensureInit();
    return this.activeCollectionId;
  }

  public async setActiveCollectionId(collectionId: string): Promise<void> {
    await this.ensureInit();
    if (this.collections.some((c) => c.id === collectionId)) {
      this.activeCollectionId = collectionId;
      await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_COLLECTION_ID, collectionId);
    }
  }

  public async saveCollection(collection: Collection): Promise<Collection> {
    await this.ensureInit();
    const now = new Date().toISOString();
    const next: Collection = {
      ...collection,
      createdAt: collection.createdAt || now,
      updatedAt: collection.updatedAt || now,
    };

    const idx = this.collections.findIndex((c) => c.id === next.id);
    if (idx >= 0) {
      this.collections[idx] = next;
    } else {
      this.collections.push(next);
    }

    // Se havia tombstone desse ID e usuário recriou explicitamente, remove do tombstone
    this.tombstones.deletedCollectionIds = this.tombstones.deletedCollectionIds.filter(
      (id) => id !== next.id
    );

    await Promise.all([this.persistCollections(), this.persistTombstones()]);
    return next;
  }

  public async deleteCollection(collectionId: string): Promise<void> {
    await this.ensureInit();
    const remaining = this.collections.filter((c) => c.id !== collectionId);

    const removedItemIds = this.items
      .filter((item) => item.collectionId === collectionId)
      .map((item) => item.id);

    this.items = this.items.filter((item) => item.collectionId !== collectionId);
    this.tombstones.deletedCollectionIds = Array.from(
      new Set([...this.tombstones.deletedCollectionIds, collectionId])
    );
    this.tombstones.deletedItemIds = Array.from(
      new Set([...this.tombstones.deletedItemIds, ...removedItemIds])
    );

    if (remaining.length === 0) {
      const seeded = createDefaultCollection();
      this.collections = [seeded];
      this.activeCollectionId = seeded.id;
    } else {
      this.collections = remaining;
      if (this.activeCollectionId === collectionId) {
        this.activeCollectionId = remaining[0].id;
      }
    }

    await Promise.all([
      this.persistCollections(),
      this.persistItems(),
      this.persistTombstones(),
      AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_COLLECTION_ID, this.activeCollectionId),
    ]);
  }

  public async listCustomTemplates(): Promise<CollectionTemplate[]> {
    await this.ensureInit();
    return [...this.customTemplates];
  }

  public async saveCustomTemplate(template: CollectionTemplate): Promise<CollectionTemplate> {
    await this.ensureInit();
    const idx = this.customTemplates.findIndex((t) => t.id === template.id);
    if (idx >= 0) {
      this.customTemplates[idx] = template;
    } else {
      this.customTemplates.push(template);
    }
    await this.persistCustomTemplates();
    return template;
  }

  private normalizeCatalogItem(raw: CatalogItem): CatalogItem {
    const template = resolveTemplateById(raw.templateId, this.customTemplates);
    const customFields = normalizeCustomFieldsForTemplate(
      (raw.customFields || {}) as Record<string, unknown>,
      template
    );
    const codigoBarras = normalizeBarcode(raw.codigoBarras);
    const displayTitle =
      raw.displayTitle?.trim() || buildItemDisplayTitle(customFields, template);
    const tags = Array.from(
      new Set((raw.tags || []).map((t) => t.trim()).filter(Boolean))
    );

    const prepared: CatalogItem = {
      ...raw,
      displayTitle,
      codigoBarras,
      tags,
      customFields,
      media: raw.media || [],
      searchTokens: [],
    };
    prepared.searchTokens = buildItemSearchTokens(prepared, template);
    return prepared;
  }

  public async listAllItems(): Promise<CatalogItem[]> {
    await this.ensureInit();
    return [...this.items].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  public async listItemsByCollection(collectionId: string): Promise<CatalogItem[]> {
    await this.ensureInit();
    return this.items
      .filter((i) => i.collectionId === collectionId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public async getItemById(itemId: string): Promise<CatalogItem | null> {
    await this.ensureInit();
    return this.items.find((i) => i.id === itemId) || null;
  }

  public async upsertItem(item: CatalogItem): Promise<CatalogItem> {
    await this.ensureInit();
    const now = new Date().toISOString();
    const normalized = this.normalizeCatalogItem({
      ...item,
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now,
    });

    const idx = this.items.findIndex((existing) => existing.id === normalized.id);
    if (idx >= 0) {
      this.items[idx] = normalized;
    } else {
      this.items.unshift(normalized);
    }

    this.tombstones.deletedItemIds = this.tombstones.deletedItemIds.filter(
      (id) => id !== normalized.id
    );

    await Promise.all([this.persistItems(), this.persistTombstones()]);
    return normalized;
  }

  public async bulkUpsertItems(itemsToSave: CatalogItem[]): Promise<CatalogItem[]> {
    await this.ensureInit();
    if (itemsToSave.length === 0) return [];
    const now = new Date().toISOString();
    const saved: CatalogItem[] = [];
    const savedIds = new Set<string>();

    for (const raw of itemsToSave) {
      const normalized = this.normalizeCatalogItem({
        ...raw,
        createdAt: raw.createdAt || now,
        updatedAt: raw.updatedAt || now,
      });
      const idx = this.items.findIndex((existing) => existing.id === normalized.id);
      if (idx >= 0) {
        this.items[idx] = normalized;
      } else {
        this.items.unshift(normalized);
      }
      saved.push(normalized);
      savedIds.add(normalized.id);
    }

    this.tombstones.deletedItemIds = this.tombstones.deletedItemIds.filter(
      (id) => !savedIds.has(id)
    );

    await Promise.all([this.persistItems(), this.persistTombstones()]);
    return saved;
  }

  public async deleteItem(itemId: string): Promise<void> {
    await this.ensureInit();
    this.items = this.items.filter((i) => i.id !== itemId);
    this.tombstones.deletedItemIds = Array.from(
      new Set([...this.tombstones.deletedItemIds, itemId])
    );
    await Promise.all([this.persistItems(), this.persistTombstones()]);
  }

  public async queryFacetedItems(
    collectionId: string,
    searchQuery: string,
    filters: FacetFilterState,
    template: CollectionTemplate
  ): Promise<FacetedQueryResult> {
    await this.ensureInit();
    const collectionItems = await this.listItemsByCollection(collectionId);
    const normQuery = stripAccentsAndNormalize(searchQuery);
    const queryWords = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];

    // 1. Filtra por texto e status primeiro para calcular opções dinâmicas dos chips
    const baseMatched = collectionItems.filter((item) => {
      if (filters.status && filters.status !== 'all' && item.status !== filters.status) {
        return false;
      }
      if (queryWords.length === 0) return true;
      const joinedTokens = item.searchTokens.join(' ');
      return queryWords.every((word) => joinedTokens.includes(word));
    });

    // 2. Gera contadores facetados progressivos (ex: Marca -> Sabor -> Volume)
    const facetOptions: Record<string, FacetOptionCount[]> = {};
    let progressivePool = baseMatched;

    for (const facetKey of template.quickFacetKeys) {
      const countMap = new Map<string, { label: string; count: number }>();
      for (const item of progressivePool) {
        const rawVal = item.customFields[facetKey];
        if (rawVal === undefined || rawVal === null || rawVal === '') continue;
        const valStr = Array.isArray(rawVal) ? rawVal[0] : String(rawVal);
        if (!valStr) continue;
        const normKey = stripAccentsAndNormalize(valStr);
        const label =
          facetKey === 'volumeMl' && !valStr.toLowerCase().includes('ml')
            ? `${valStr} mL`
            : valStr;
        const prev = countMap.get(normKey);
        countMap.set(normKey, {
          label: prev?.label || label,
          count: (prev?.count || 0) + 1,
        });
      }

      facetOptions[facetKey] = Array.from(countMap.entries())
        .map(([value, meta]) => ({
          value,
          label: meta.label,
          count: meta.count,
        }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

      const selectedFacet = filters.facets[facetKey];
      if (selectedFacet) {
        const normSelected = stripAccentsAndNormalize(selectedFacet);
        progressivePool = progressivePool.filter((item) => {
          const val = item.customFields[facetKey];
          if (val === undefined || val === null) return false;
          const valStr = Array.isArray(val) ? val.join(' ') : String(val);
          return stripAccentsAndNormalize(valStr) === normSelected;
        });
      }
    }

    return {
      items: progressivePool,
      totalInCollection: collectionItems.length,
      facetOptions,
    };
  }

  public async computeCollectionStats(
    collectionId: string,
    template: CollectionTemplate
  ): Promise<CollectionStats> {
    await this.ensureInit();
    const items = await this.listItemsByCollection(collectionId);

    let inCollectionCount = 0;
    let wishlistCount = 0;
    let duplicateTradeCount = 0;
    let totalEstimatedSpent = 0;
    let ratingSum = 0;
    let ratingCount = 0;

    const brandCounts = new Map<string, number>();
    const volumeCounts = new Map<string, number>();
    const countryCounts = new Map<string, number>();
    const primaryFacetCounts = new Map<string, number>();
    const primaryKey = template.quickFacetKeys[0] || template.titleFieldKeys[0];

    for (const item of items) {
      if (item.status === 'in_collection') inCollectionCount++;
      else if (item.status === 'wishlist') wishlistCount++;
      else if (item.status === 'duplicate_trade') duplicateTradeCount++;

      if (typeof item.acquisition?.precoPago === 'number' && Number.isFinite(item.acquisition.precoPago)) {
        totalEstimatedSpent += item.acquisition.precoPago;
      }
      if (
        typeof item.acquisition?.notaPessoal === 'number' &&
        item.acquisition.notaPessoal >= 1 &&
        item.acquisition.notaPessoal <= 5
      ) {
        ratingSum += item.acquisition.notaPessoal;
        ratingCount++;
      }

      const brand = item.customFields.marca;
      if (typeof brand === 'string' && brand.trim()) {
        brandCounts.set(brand, (brandCounts.get(brand) || 0) + 1);
      }

      const vol = item.customFields.volumeMl;
      if (vol !== undefined && vol !== null && vol !== '') {
        const label = `${vol} mL`;
        volumeCounts.set(label, (volumeCounts.get(label) || 0) + 1);
      }

      const country = item.customFields.paisOrigem || item.customFields.paisEmissor;
      if (typeof country === 'string' && country.trim()) {
        countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
      }

      if (primaryKey) {
        const pVal = item.customFields[primaryKey];
        if (typeof pVal === 'string' && pVal.trim()) {
          primaryFacetCounts.set(pVal, (primaryFacetCounts.get(pVal) || 0) + 1);
        }
      }
    }

    const toSortedList = (map: Map<string, number>) =>
      Array.from(map.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    return {
      collectionId,
      totalItems: items.length,
      inCollectionCount,
      wishlistCount,
      duplicateTradeCount,
      totalEstimatedSpent: Number(totalEstimatedSpent.toFixed(2)),
      averageRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : null,
      topBrands: toSortedList(brandCounts).slice(0, 8),
      byVolume: toSortedList(volumeCounts),
      byCountry: toSortedList(countryCounts).slice(0, 8),
      byPrimaryFacet: toSortedList(primaryFacetCounts).slice(0, 8),
    };
  }

  public async getTombstones(): Promise<TombstoneRegistry> {
    await this.ensureInit();
    return {
      deletedCollectionIds: [...this.tombstones.deletedCollectionIds],
      deletedItemIds: [...this.tombstones.deletedItemIds],
      deletedTemplateIds: [...this.tombstones.deletedTemplateIds],
    };
  }

  public async applyMergedSnapshot(params: {
    collections: Collection[];
    customTemplates: CollectionTemplate[];
    items: CatalogItem[];
    tombstones: TombstoneRegistry;
  }): Promise<void> {
    await this.ensureInit();
    this.customTemplates = params.customTemplates;
    this.collections =
      params.collections.length > 0 ? params.collections : [createDefaultCollection()];
    this.items = params.items.map((item) => this.normalizeCatalogItem(item));
    this.tombstones = params.tombstones;

    if (!this.collections.some((c) => c.id === this.activeCollectionId)) {
      this.activeCollectionId = this.collections[0].id;
    }

    await Promise.all([
      this.persistCollections(),
      this.persistCustomTemplates(),
      this.persistItems(),
      this.persistTombstones(),
      AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_COLLECTION_ID, this.activeCollectionId),
    ]);
  }

  public async clearAllLocalData(): Promise<void> {
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.COLLECTIONS,
      STORAGE_KEYS.CUSTOM_TEMPLATES,
      STORAGE_KEYS.ITEMS,
      STORAGE_KEYS.TOMBSTONES,
      STORAGE_KEYS.ACTIVE_COLLECTION_ID,
    ]);
    this.resetMemoryCache();
    await this.initialize();
  }
}

export const offlineRepository = new OfflineCollectionRepository();
