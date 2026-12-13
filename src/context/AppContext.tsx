import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  NATIVE_COLLECTION_PRESETS,
  resolveTemplateById,
} from '../data/presets/collectionPresets';
import { offlineRepository } from '../repositories/OfflineCollectionRepository';
import { BatchImportQueue } from '../services/ai/BatchImportQueue';
import { GoogleDriveSyncService } from '../services/sync/GoogleDriveSyncService';
import { SmartMergeEngine } from '../services/sync/SmartMergeEngine';
import { KatalogoBackupPayload } from '../services/sync/types';
import { AiProviderConfig, BatchQueueItem, BatchQueueProgress } from '../types/ai';
import {
  CatalogItem,
  Collection,
  CollectionStats,
  CollectionTemplate,
} from '../types/collection';
import { buildItemDisplayTitle, buildItemSearchTokens } from '../utils/normalization';

const AI_CONFIG_KEY = '@katalogo:ai_config_v1';
const SECURE_API_KEY = 'katalogo_ai_api_key_v1';
const SECURE_DRIVE_TOKEN = 'katalogo_drive_token_v1';

const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: 'gemini',
  apiKey: process.env.EXPO_PUBLIC_GEMINI_API_KEY || '',
  model: 'gemini-2.5-flash',
  ollamaBaseUrl: process.env.EXPO_PUBLIC_OLLAMA_BASE_URL || 'http://localhost:11434',
  enableOpenFoodFactsFallback: true,
  batchDelayMs: 650,
  batchMaxRetries: 3,
};

async function readSecret(key: string): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      return (await AsyncStorage.getItem(`@katalogo:sec:${key}`)) || '';
    } catch {
      return '';
    }
  }
  try {
    return (await SecureStore.getItemAsync(key)) || '';
  } catch {
    return '';
  }
}

async function writeSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      await AsyncStorage.setItem(`@katalogo:sec:${key}`, value);
    } catch {}
    return;
  }
  try {
    if (value) {
      await SecureStore.setItemAsync(key, value);
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {}
}

export interface AppContextValue {
  ready: boolean;
  collections: Collection[];
  customTemplates: CollectionTemplate[];
  allTemplates: CollectionTemplate[];
  activeCollection: Collection;
  activeTemplate: CollectionTemplate;
  activeItems: CatalogItem[];
  allItems: CatalogItem[];
  activeStats: CollectionStats;
  aiConfig: AiProviderConfig;
  driveAccessToken: string;
  batchQueue: BatchImportQueue;
  batchItems: BatchQueueItem[];
  batchProgress: BatchQueueProgress;
  refreshState: () => Promise<void>;
  setActiveCollection: (collectionId: string) => Promise<void>;
  createCollection: (params: {
    name: string;
    description?: string;
    templateId: string;
    customTemplate?: CollectionTemplate;
  }) => Promise<Collection>;
  upsertItem: (item: CatalogItem) => Promise<CatalogItem>;
  bulkSaveItems: (items: CatalogItem[]) => Promise<CatalogItem[]>;
  deleteItem: (itemId: string) => Promise<void>;
  updateAiConfig: (patch: Partial<AiProviderConfig>) => Promise<void>;
  setDriveAccessToken: (token: string) => Promise<void>;
  exportBackupJson: () => Promise<string>;
  importBackupJson: (jsonText: string) => Promise<{
    itemsCount: number;
    collectionsCount: number;
    conflictsResolved: number;
  }>;
  syncWithDrive: () => Promise<{ ok: boolean; message: string }>;
  seedDemoBeverageCans: () => Promise<number>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CollectionTemplate[]>([]);
  const [activeCollectionId, setActiveCollectionIdState] = useState<string>('');
  const [allItems, setAllItems] = useState<CatalogItem[]>([]);
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(DEFAULT_AI_CONFIG);
  const [driveAccessToken, setDriveAccessTokenState] = useState<string>('');

  const batchQueueRef = useRef<BatchImportQueue>(new BatchImportQueue());
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>([]);
  const [batchProgress, setBatchProgress] = useState<BatchQueueProgress>(
    batchQueueRef.current.getProgress()
  );

  useEffect(() => {
    return batchQueueRef.current.subscribe((items, progress) => {
      setBatchItems(items);
      setBatchProgress(progress);
    });
  }, []);

  const refreshState = useCallback(async () => {
    await offlineRepository.initialize();
    const [cols, tpls, activeId, items] = await Promise.all([
      offlineRepository.listCollections(),
      offlineRepository.listCustomTemplates(),
      offlineRepository.getActiveCollectionId(),
      offlineRepository.listAllItems(),
    ]);
    setCollections(cols);
    setCustomTemplates(tpls);
    setActiveCollectionIdState(activeId);
    setAllItems(items);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await refreshState();
      try {
        const [rawAi, storedApiKey, storedDriveToken] = await Promise.all([
          AsyncStorage.getItem(AI_CONFIG_KEY),
          readSecret(SECURE_API_KEY),
          readSecret(SECURE_DRIVE_TOKEN),
        ]);
        if (mounted) {
          if (rawAi) {
            const parsed = JSON.parse(rawAi) as Partial<AiProviderConfig>;
            setAiConfig((prev) => ({
              ...prev,
              ...parsed,
              apiKey: storedApiKey || parsed.apiKey || prev.apiKey,
            }));
          } else if (storedApiKey) {
            setAiConfig((prev) => ({ ...prev, apiKey: storedApiKey }));
          }
          if (storedDriveToken) {
            setDriveAccessTokenState(storedDriveToken);
          }
        }
      } catch {}
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshState]);

  const allTemplates = useMemo(
    () => [...NATIVE_COLLECTION_PRESETS, ...customTemplates],
    [customTemplates]
  );

  const activeCollection = useMemo<Collection>(() => {
    const found = collections.find((c) => c.id === activeCollectionId);
    return (
      found ||
      collections[0] || {
        id: 'col_default_latinhas',
        name: 'Minha Coleção de Latinhas',
        templateId: 'preset_beverage_cans',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );
  }, [collections, activeCollectionId]);

  const activeTemplate = useMemo(
    () => resolveTemplateById(activeCollection.templateId, customTemplates),
    [activeCollection.templateId, customTemplates]
  );

  const activeItems = useMemo(
    () => allItems.filter((item) => item.collectionId === activeCollection.id),
    [allItems, activeCollection.id]
  );

  const activeStats = useMemo<CollectionStats>(() => {
    let inCollectionCount = 0;
    let wishlistCount = 0;
    let duplicateTradeCount = 0;
    let totalEstimatedSpent = 0;
    let ratingSum = 0;
    let ratingCount = 0;
    const brandMap = new Map<string, number>();
    const volMap = new Map<string, number>();
    const countryMap = new Map<string, number>();
    const primaryMap = new Map<string, number>();
    const primaryKey = activeTemplate.quickFacetKeys[0] || activeTemplate.titleFieldKeys[0];

    for (const item of activeItems) {
      if (item.status === 'in_collection') inCollectionCount++;
      else if (item.status === 'wishlist') wishlistCount++;
      else duplicateTradeCount++;

      if (typeof item.acquisition?.precoPago === 'number') {
        totalEstimatedSpent += item.acquisition.precoPago;
      }
      if (typeof item.acquisition?.notaPessoal === 'number') {
        ratingSum += item.acquisition.notaPessoal;
        ratingCount++;
      }

      const brand = item.customFields.marca;
      if (typeof brand === 'string' && brand) {
        brandMap.set(brand, (brandMap.get(brand) || 0) + 1);
      }
      const vol = item.customFields.volumeMl;
      if (vol !== undefined && vol !== null && vol !== '') {
        const lbl = `${vol} mL`;
        volMap.set(lbl, (volMap.get(lbl) || 0) + 1);
      }
      const country = item.customFields.paisOrigem || item.customFields.paisEmissor;
      if (typeof country === 'string' && country) {
        countryMap.set(country, (countryMap.get(country) || 0) + 1);
      }
      if (primaryKey) {
        const pv = item.customFields[primaryKey];
        if (typeof pv === 'string' && pv) {
          primaryMap.set(pv, (primaryMap.get(pv) || 0) + 1);
        }
      }
    }

    const toSorted = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    return {
      collectionId: activeCollection.id,
      totalItems: activeItems.length,
      inCollectionCount,
      wishlistCount,
      duplicateTradeCount,
      totalEstimatedSpent: Number(totalEstimatedSpent.toFixed(2)),
      averageRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : null,
      topBrands: toSorted(brandMap).slice(0, 8),
      byVolume: toSorted(volMap),
      byCountry: toSorted(countryMap).slice(0, 8),
      byPrimaryFacet: toSorted(primaryMap).slice(0, 8),
    };
  }, [activeItems, activeCollection.id, activeTemplate]);

  const setActiveCollection = useCallback(async (collectionId: string) => {
    await offlineRepository.setActiveCollectionId(collectionId);
    setActiveCollectionIdState(collectionId);
  }, []);

  const createCollection = useCallback(
    async (params: {
      name: string;
      description?: string;
      templateId: string;
      customTemplate?: CollectionTemplate;
    }) => {
      const now = new Date().toISOString();
      let finalTemplateId = params.templateId;
      if (params.customTemplate) {
        await offlineRepository.saveCustomTemplate(params.customTemplate);
        finalTemplateId = params.customTemplate.id;
      }
      const tpl = resolveTemplateById(finalTemplateId, [
        ...customTemplates,
        ...(params.customTemplate ? [params.customTemplate] : []),
      ]);
      const created: Collection = {
        id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: params.name.trim() || tpl.name,
        description: params.description?.trim(),
        templateId: tpl.id,
        icon: tpl.icon,
        accentColor: tpl.accentColor,
        createdAt: now,
        updatedAt: now,
      };
      await offlineRepository.saveCollection(created);
      await offlineRepository.setActiveCollectionId(created.id);
      await refreshState();
      return created;
    },
    [customTemplates, refreshState]
  );

  const upsertItem = useCallback(
    async (item: CatalogItem) => {
      const saved = await offlineRepository.upsertItem(item);
      await refreshState();
      return saved;
    },
    [refreshState]
  );

  const bulkSaveItems = useCallback(
    async (items: CatalogItem[]) => {
      const saved = await offlineRepository.bulkUpsertItems(items);
      await refreshState();
      return saved;
    },
    [refreshState]
  );

  const deleteItem = useCallback(
    async (itemId: string) => {
      await offlineRepository.deleteItem(itemId);
      await refreshState();
    },
    [refreshState]
  );

  const updateAiConfig = useCallback(async (patch: Partial<AiProviderConfig>) => {
    setAiConfig((prev) => {
      const next = { ...prev, ...patch };
      const { apiKey: secret, ...publicConfig } = next;
      AsyncStorage.setItem(AI_CONFIG_KEY, JSON.stringify(publicConfig)).catch(() => {});
      if (patch.apiKey !== undefined) {
        writeSecret(SECURE_API_KEY, secret || '').catch(() => {});
      }
      return next;
    });
  }, []);

  const setDriveAccessToken = useCallback(async (token: string) => {
    setDriveAccessTokenState(token);
    await writeSecret(SECURE_DRIVE_TOKEN, token);
  }, []);

  const exportBackupJson = useCallback(async () => {
    const tombstones = await offlineRepository.getTombstones();
    const payload = GoogleDriveSyncService.buildBackupPayload({
      collections,
      customTemplates,
      items: allItems,
      tombstones,
      deviceLabel: Platform.OS,
    });
    return JSON.stringify(payload, null, 2);
  }, [collections, customTemplates, allItems]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const remote = JSON.parse(jsonText) as KatalogoBackupPayload;
      if (!remote || !Array.isArray(remote.items) || !Array.isArray(remote.collections)) {
        throw new Error('Arquivo de backup inválido para o Katalogo.');
      }
      const tombstones = await offlineRepository.getTombstones();
      const localPayload = GoogleDriveSyncService.buildBackupPayload({
        collections,
        customTemplates,
        items: allItems,
        tombstones,
      });
      const merge = SmartMergeEngine.merge(localPayload, remote);
      await offlineRepository.applyMergedSnapshot({
        collections: merge.merged.collections,
        customTemplates: merge.merged.customTemplates,
        items: merge.merged.items,
        tombstones: merge.merged.tombstones,
      });
      await refreshState();
      return {
        itemsCount: merge.merged.items.length,
        collectionsCount: merge.merged.collections.length,
        conflictsResolved: merge.conflictsResolved,
      };
    },
    [collections, customTemplates, allItems, refreshState]
  );

  const syncWithDrive = useCallback(async () => {
    try {
      const tombstones = await offlineRepository.getTombstones();
      const localPayload = GoogleDriveSyncService.buildBackupPayload({
        collections,
        customTemplates,
        items: allItems,
        tombstones,
        deviceLabel: Platform.OS,
      });
      const res = await GoogleDriveSyncService.syncWithGoogleDrive(
        driveAccessToken,
        localPayload
      );
      if (res.ok && res.mergeResult?.hasLocalChangesToApply) {
        await offlineRepository.applyMergedSnapshot({
          collections: res.mergeResult.merged.collections,
          customTemplates: res.mergeResult.merged.customTemplates,
          items: res.mergeResult.merged.items,
          tombstones: res.mergeResult.merged.tombstones,
        });
        await refreshState();
      }
      return { ok: res.ok, message: res.message };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Erro ao sincronizar com Google Drive.',
      };
    }
  }, [collections, customTemplates, allItems, driveAccessToken, refreshState]);

  const seedDemoBeverageCans = useCallback(async () => {
    const now = new Date().toISOString();
    const tpl = resolveTemplateById('preset_beverage_cans', customTemplates);
    const samples: Array<{
      fields: Record<string, unknown>;
      status: CatalogItem['status'];
      barcode?: string;
    }> = [
      {
        fields: {
          marca: 'Monster Energy',
          linha: 'Ultra',
          sabor: 'Zero Ultra (Branca)',
          volumeMl: 473,
          paisOrigem: 'Brasil',
          coresPredominantes: ['Branco', 'Prata'],
          acabamentoLata: 'Fosca / Texturizada',
        },
        status: 'in_collection',
        barcode: '070847022305',
      },
      {
        fields: {
          marca: 'Monster Energy',
          linha: 'Juice',
          sabor: 'Mango Loco',
          volumeMl: 473,
          edicaoOuAno: 'Arte Caveira Mexicana',
          paisOrigem: 'Brasil',
          coresPredominantes: ['Azul', 'Laranja'],
        },
        status: 'in_collection',
        barcode: '070847035916',
      },
      {
        fields: {
          marca: 'Coca-Cola',
          linha: 'Creations',
          sabor: 'Y3000 Zero Açúcar',
          volumeMl: 310,
          edicaoOuAno: 'Edição Limitada Futurista',
          paisOrigem: 'Brasil',
          coresPredominantes: ['Prata', 'Roxo'],
        },
        status: 'in_collection',
      },
      {
        fields: {
          marca: 'Red Bull',
          linha: 'Summer Edition',
          sabor: 'Maracujá & Melão',
          volumeMl: 250,
          edicaoOuAno: 'Summer 2024',
          paisOrigem: 'Áustria',
          coresPredominantes: ['Verde', 'Prata'],
        },
        status: 'wishlist',
      },
    ];

    const built: CatalogItem[] = samples.map((s, idx) => {
      const customFields = s.fields as CatalogItem['customFields'];
      const displayTitle = buildItemDisplayTitle(customFields, tpl);
      const item: CatalogItem = {
        id: `demo_can_${Date.now()}_${idx}`,
        collectionId: activeCollection.id,
        templateId: tpl.id,
        displayTitle,
        status: s.status,
        codigoBarras: s.barcode,
        tags: ['exemplo', 'lata'],
        confiancaIa: 1,
        customFields,
        media: [],
        searchTokens: [],
        createdAt: now,
        updatedAt: now,
      };
      item.searchTokens = buildItemSearchTokens(item, tpl);
      return item;
    });

    await bulkSaveItems(built);
    return built.length;
  }, [activeCollection.id, customTemplates, bulkSaveItems]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      collections,
      customTemplates,
      allTemplates,
      activeCollection,
      activeTemplate,
      activeItems,
      allItems,
      activeStats,
      aiConfig,
      driveAccessToken,
      batchQueue: batchQueueRef.current,
      batchItems,
      batchProgress,
      refreshState,
      setActiveCollection,
      createCollection,
      upsertItem,
      bulkSaveItems,
      deleteItem,
      updateAiConfig,
      setDriveAccessToken,
      exportBackupJson,
      importBackupJson,
      syncWithDrive,
      seedDemoBeverageCans,
    }),
    [
      ready,
      collections,
      customTemplates,
      allTemplates,
      activeCollection,
      activeTemplate,
      activeItems,
      allItems,
      activeStats,
      aiConfig,
      driveAccessToken,
      batchItems,
      batchProgress,
      refreshState,
      setActiveCollection,
      createCollection,
      upsertItem,
      bulkSaveItems,
      deleteItem,
      updateAiConfig,
      setDriveAccessToken,
      exportBackupJson,
      importBackupJson,
      syncWithDrive,
      seedDemoBeverageCans,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp deve ser usado dentro de AppProvider.');
  }
  return ctx;
}
