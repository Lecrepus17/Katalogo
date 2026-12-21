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
import { Platform } from 'react-native';
import {
  NATIVE_COLLECTION_PRESETS,
  resolveTemplateById,
} from '../data/presets/collectionPresets';
import { offlineRepository } from '../repositories/OfflineCollectionRepository';
import { BatchImportQueue } from '../services/ai/BatchImportQueue';
import { resolveSupabaseVisionProxyUrl } from '../services/ai/VisionCatalogService';
import {
  cleanupOrphanedMediaFiles,
  CleanupOrphanedMediaResult,
  getLocalMediaStorageStats,
  LocalMediaStorageStats,
  readStoredMediaBase64,
  storeRestoredMediaBase64,
} from '../services/media/ImageStorageService';
import {
  appUpdateService,
  UpdateCheckResult,
} from '../services/sync/AppUpdateService';
import {
  exportFullZipBackup,
  importFullZipBackup,
} from '../services/sync/BackupArchiveService';
import {
  CloudSyncManager,
  CloudSyncStatus,
} from '../services/sync/CloudSyncManager';
import {
  authenticateWithGoogleDrive,
  ensureValidGoogleAccessToken,
  GoogleAuthSession,
  isGoogleAccessTokenFresh,
  resolveGoogleOAuthBrokerUrl,
  revokeGoogleBrokerSession,
} from '../services/sync/GoogleAuthService';
import { GoogleDriveSyncService } from '../services/sync/GoogleDriveSyncService';
import { SmartMergeEngine } from '../services/sync/SmartMergeEngine';
import {
  DEFAULT_SUPABASE_SYNC_CONFIG,
  SupabaseSyncConfig,
  SupabaseSyncService,
} from '../services/sync/SupabaseSyncService';
import { KatalogoBackupPayload } from '../services/sync/types';
import { AiProviderConfig, BatchQueueItem, BatchQueueProgress } from '../types/ai';
import {
  CatalogItem,
  Collection,
  CollectionStats,
  CollectionTemplate,
  ItemMediaAsset,
  ItemStatus,
} from '../types/collection';
import { buildItemDisplayTitle, buildItemSearchTokens } from '../utils/normalization';
import {
  getSecureItem,
  SECURE_STORAGE_KEYS,
  setSecureItem,
  WebSecureStorageMode,
} from '../utils/secureStorage';

const AI_CONFIG_KEY = '@katalogo:ai_config_v1';
const GOOGLE_CLIENT_ID_KEY = '@katalogo:google_client_id_v1';
const GOOGLE_AUTH_META_KEY = '@katalogo:google_auth_meta_v1';
const SUPABASE_CONFIG_KEY = '@katalogo:supabase_config_v1';
const BATCH_QUEUE_KEY = '@katalogo:batch_queue_v1';
const BACKUP_HEALTH_KEY = '@katalogo:backup_health_v1';
const AUTO_SYNC_DRIVE_KEY = '@katalogo:auto_sync_drive_v1';

export type BackupMethod = 'zip' | 'json' | 'drive' | 'supabase';

export interface BackupHealthInfo {
  lastBackupAt: string | null;
  lastBackupMethod: BackupMethod | null;
  lastBackupItemCount: number;
  itemsChangedSinceBackup: number;
  daysSinceLastBackup: number | null;
}

export interface PendingShelfFilter {
  facetKey: string;
  value: string;
}

const DEFAULT_BACKUP_HEALTH_STATE = {
  lastBackupAt: null as string | null,
  lastBackupMethod: null as BackupMethod | null,
  lastBackupItemCount: 0,
  itemsChangedSinceBackup: 0,
};
const SECURE_API_KEY = SECURE_STORAGE_KEYS.AI_API_KEY;
const SECURE_DRIVE_TOKEN = SECURE_STORAGE_KEYS.DRIVE_ACCESS_TOKEN;
const SECURE_DRIVE_REFRESH_TOKEN = SECURE_STORAGE_KEYS.DRIVE_REFRESH_TOKEN;
const SECURE_DRIVE_BROKER_HANDLE = SECURE_STORAGE_KEYS.DRIVE_BROKER_HANDLE;
const SECURE_GOOGLE_CLIENT_SECRET = SECURE_STORAGE_KEYS.GOOGLE_CLIENT_SECRET;
const SECURE_SUPABASE_ANON_KEY = SECURE_STORAGE_KEYS.SUPABASE_ANON_KEY;

const ENV_GOOGLE_CLIENT_ID =
  Platform.OS === 'web'
    ? process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
      process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
      ''
    : process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
      process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
      '';

const ENV_GOOGLE_OAUTH_BROKER_URL = process.env.EXPO_PUBLIC_GOOGLE_OAUTH_BROKER_URL || '';

const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-flash-lite-latest',
  ollamaBaseUrl: process.env.EXPO_PUBLIC_OLLAMA_BASE_URL || 'http://localhost:11434',
  useSupabaseProxy: true,
  supabaseProxyUrl: resolveSupabaseVisionProxyUrl(
    process.env.EXPO_PUBLIC_VISION_PROXY_URL,
    process.env.EXPO_PUBLIC_SUPABASE_URL
  ),
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
  offlineFallback: true,
  enableOpenFoodFactsFallback: true,
  batchDelayMs: 650,
  batchMaxRetries: 3,
};

async function readSecret(
  key: string,
  webMode: WebSecureStorageMode = 'session'
): Promise<string> {
  const secureVal = await getSecureItem(key, webMode);
  if (secureVal) return secureVal;

  // Migração silenciosa de segredos legados salvos em AsyncStorage plaintext
  const legacyKey = `@katalogo:sec:${key}`;
  try {
    const legacy = await AsyncStorage.getItem(legacyKey);
    if (legacy) {
      await setSecureItem(key, legacy, webMode);
      await AsyncStorage.removeItem(legacyKey);
      return legacy;
    }
  } catch {}
  return '';
}

async function writeSecret(
  key: string,
  value: string,
  webMode: WebSecureStorageMode = 'session'
): Promise<void> {
  await setSecureItem(key, value, webMode);
  try {
    await AsyncStorage.removeItem(`@katalogo:sec:${key}`);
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
  googleClientId: string;
  googleClientSecret: string;
  googleAuthSession: GoogleAuthSession;
  driveAccessToken: string;
  supabaseConfig: SupabaseSyncConfig;
  batchQueue: BatchImportQueue;
  batchItems: BatchQueueItem[];
  batchProgress: BatchQueueProgress;
  backupHealth: BackupHealthInfo;
  autoSyncDriveOnOpen: boolean;
  pendingShelfFilter: PendingShelfFilter | null;
  requestShelfFilter: (facetKey: string, value: string) => void;
  clearPendingShelfFilter: () => void;
  setAutoSyncDriveOnOpen: (enabled: boolean) => Promise<void>;
  refreshState: () => Promise<void>;
  setActiveCollection: (collectionId: string) => Promise<void>;
  createCollection: (params: {
    name: string;
    description?: string;
    templateId: string;
    customTemplate?: CollectionTemplate;
  }) => Promise<Collection>;
  updateCollection: (collection: Collection) => Promise<Collection>;
  deleteCollection: (collectionId: string) => Promise<void>;
  updateCustomTemplate: (template: CollectionTemplate) => Promise<CollectionTemplate>;
  upsertItem: (item: CatalogItem) => Promise<CatalogItem>;
  bulkSaveItems: (items: CatalogItem[]) => Promise<CatalogItem[]>;
  bulkUpdateItemsStatus: (itemIds: string[], status: ItemStatus) => Promise<number>;
  bulkMoveItemsToCollection: (itemIds: string[], targetCollectionId: string) => Promise<number>;
  bulkDeleteItems: (itemIds: string[]) => Promise<number>;
  deleteItem: (itemId: string) => Promise<void>;
  updateAiConfig: (patch: Partial<AiProviderConfig>) => Promise<void>;
  setGoogleClientId: (clientId: string) => Promise<void>;
  setGoogleClientSecret: (clientSecret: string) => Promise<void>;
  setDriveAccessToken: (token: string) => Promise<void>;
  connectGoogleDriveOAuth: () => Promise<{ ok: boolean; message: string }>;
  refreshGoogleDriveSession: () => Promise<{ ok: boolean; message: string }>;
  disconnectGoogleDrive: () => Promise<void>;
  updateSupabaseConfig: (patch: Partial<SupabaseSyncConfig>) => Promise<void>;
  exportBackupJson: () => Promise<string>;
  importBackupJson: (jsonText: string) => Promise<{
    itemsCount: number;
    collectionsCount: number;
    conflictsResolved: number;
  }>;
  exportBackupZip: () => Promise<{
    bytes: Uint8Array;
    photosIncluded: number;
    itemsCount: number;
  }>;
  importBackupZip: (zipBytes: Uint8Array) => Promise<{
    itemsCount: number;
    collectionsCount: number;
    conflictsResolved: number;
    photosRestored: number;
  }>;
  syncWithDrive: () => Promise<{ ok: boolean; message: string }>;
  deleteCloudDriveBackup: () => Promise<{ ok: boolean; deletedCount: number; message: string }>;
  syncStatus: CloudSyncStatus;
  lastSyncAt: string | null;
  lastSyncMessage: string | null;
  syncWithSupabase: () => Promise<{ ok: boolean; message: string }>;
  getStorageStats: () => Promise<LocalMediaStorageStats>;
  cleanupUnusedMedia: () => Promise<CleanupOrphanedMediaResult>;
  seedDemoBeverageCans: () => Promise<number>;
  updateInfo: UpdateCheckResult | null;
  updateModalVisible: boolean;
  setUpdateModalVisible: (visible: boolean) => void;
  checkForUpdates: (forceCheck?: boolean) => Promise<UpdateCheckResult | null>;
  dismissUpdate: () => Promise<void>;
  quickSearchVisible: boolean;
  openQuickSearch: () => void;
  closeQuickSearch: () => void;
  onboardingVisible: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CollectionTemplate[]>([]);
  const [activeCollectionId, setActiveCollectionIdState] = useState<string>('');
  const [allItems, setAllItems] = useState<CatalogItem[]>([]);
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(DEFAULT_AI_CONFIG);
  const [googleClientId, setGoogleClientIdState] = useState<string>(ENV_GOOGLE_CLIENT_ID);
  const [googleClientSecret, setGoogleClientSecretState] = useState<string>(
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_SECRET || ''
  );
  const [googleAuthSession, setGoogleAuthSessionState] = useState<GoogleAuthSession>({
    accessToken: '',
  });
  const driveAccessToken = googleAuthSession.accessToken;
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseSyncConfig>(
    DEFAULT_SUPABASE_SYNC_CONFIG
  );
  const [backupHealthRaw, setBackupHealthRaw] = useState(DEFAULT_BACKUP_HEALTH_STATE);
  const [autoSyncDriveOnOpen, setAutoSyncDriveOnOpenState] = useState(false);
  const [pendingShelfFilter, setPendingShelfFilter] = useState<PendingShelfFilter | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [quickSearchVisible, setQuickSearchVisible] = useState(false);
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const openQuickSearch = useCallback(() => setQuickSearchVisible(true), []);
  const closeQuickSearch = useCallback(() => setQuickSearchVisible(false), []);
  const openOnboarding = useCallback(() => setOnboardingVisible(true), []);
  const closeOnboarding = useCallback(() => setOnboardingVisible(false), []);
  const autoSyncedOnOpenRef = useRef(false);
  const cloudSyncManagerRef = useRef<CloudSyncManager>(new CloudSyncManager());
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);
  const syncWithDriveRef = useRef<() => Promise<{ ok: boolean; message: string }>>(async () => ({
    ok: false,
    message: '',
  }));

  useEffect(() => {
    return cloudSyncManagerRef.current.subscribe((snap) => {
      setSyncStatus(snap.status);
      setLastSyncAt(snap.lastSyncAt);
      setLastSyncMessage(snap.lastSyncMessage);
    });
  }, []);

  const checkForUpdates = useCallback(async (forceCheck = false) => {
    if (!forceCheck && !appUpdateService.shouldAutoPromptForUpdates()) {
      setUpdateModalVisible(false);
      return null;
    }
    try {
      const result = await appUpdateService.checkForAppUpdate(forceCheck);
      if (result) {
        setUpdateInfo(result);
        if (
          appUpdateService.shouldAutoPromptForUpdates() &&
          result.hasUpdate &&
          (!result.isDismissed || result.isMandatory || forceCheck)
        ) {
          setUpdateModalVisible(true);
        }
      }
      return result;
    } catch {
      return null;
    }
  }, []);

  const dismissUpdate = useCallback(async () => {
    if (updateInfo?.latestVersion) {
      await appUpdateService.dismissUpdate(updateInfo.latestVersion);
    }
    setUpdateModalVisible(false);
  }, [updateInfo]);

  const recordBackupSuccess = useCallback(
    async (method: BackupMethod, itemCount: number) => {
      const next = {
        lastBackupAt: new Date().toISOString(),
        lastBackupMethod: method,
        lastBackupItemCount: itemCount,
        itemsChangedSinceBackup: 0,
      };
      setBackupHealthRaw(next);
      try {
        await AsyncStorage.setItem(BACKUP_HEALTH_KEY, JSON.stringify(next));
      } catch {}
    },
    []
  );

  const bumpBackupDirtyCount = useCallback((delta = 1) => {
    if (delta <= 0) return;
    setBackupHealthRaw((prev) => {
      const next = {
        ...prev,
        itemsChangedSinceBackup: prev.itemsChangedSinceBackup + delta,
      };
      AsyncStorage.setItem(BACKUP_HEALTH_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const backupHealth = useMemo<BackupHealthInfo>(() => {
    let daysSinceLastBackup: number | null = null;
    if (backupHealthRaw.lastBackupAt) {
      const elapsedMs = Date.now() - new Date(backupHealthRaw.lastBackupAt).getTime();
      if (Number.isFinite(elapsedMs) && elapsedMs >= 0) {
        daysSinceLastBackup = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));
      }
    }
    return {
      ...backupHealthRaw,
      daysSinceLastBackup,
    };
  }, [backupHealthRaw]);

  const requestShelfFilter = useCallback((facetKey: string, value: string) => {
    setPendingShelfFilter({ facetKey, value });
  }, []);

  const clearPendingShelfFilter = useCallback(() => {
    setPendingShelfFilter(null);
  }, []);

  const setAutoSyncDriveOnOpen = useCallback(async (enabled: boolean) => {
    setAutoSyncDriveOnOpenState(enabled);
    try {
      await AsyncStorage.setItem(AUTO_SYNC_DRIVE_KEY, enabled ? '1' : '0');
    } catch {}
  }, []);

  const persistGoogleSession = useCallback(async (next: GoogleAuthSession) => {
    setGoogleAuthSessionState(next);
    const meta = {
      expiresAt: next.expiresAt,
      userEmail: next.userEmail,
      connectedAt: next.connectedAt,
    };
    await Promise.all([
      writeSecret(SECURE_DRIVE_TOKEN, next.accessToken || '', 'session'),
      writeSecret(SECURE_DRIVE_REFRESH_TOKEN, next.refreshToken || '', 'memory'),
      writeSecret(SECURE_DRIVE_BROKER_HANDLE, next.brokerSessionHandle || '', 'session'),
      AsyncStorage.setItem(GOOGLE_AUTH_META_KEY, JSON.stringify(meta)).catch(() => {}),
    ]);
  }, []);

  const batchQueueRef = useRef<BatchImportQueue>(new BatchImportQueue());
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>([]);
  const [batchProgress, setBatchProgress] = useState<BatchQueueProgress>(
    batchQueueRef.current.getProgress()
  );

  const batchHydratedRef = useRef(false);

  useEffect(() => {
    return batchQueueRef.current.subscribe((items, progress) => {
      setBatchItems(items);
      setBatchProgress(progress);
      if (batchHydratedRef.current) {
        const persistable = batchQueueRef.current.exportPersistableState();
        AsyncStorage.setItem(BATCH_QUEUE_KEY, JSON.stringify(persistable)).catch(() => {});
      }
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
        const [
          rawAi,
          storedApiKey,
          storedDriveToken,
          storedDriveRefreshToken,
          storedDriveBrokerHandle,
          rawGoogleMeta,
          storedGoogleClientId,
          storedGoogleClientSecret,
          rawSupa,
          storedSupaKey,
          rawBatchQueue,
          rawBackupHealth,
          rawAutoSyncDrive,
        ] = await Promise.all([
          AsyncStorage.getItem(AI_CONFIG_KEY),
          readSecret(SECURE_API_KEY, 'session'),
          readSecret(SECURE_DRIVE_TOKEN, 'session'),
          readSecret(SECURE_DRIVE_REFRESH_TOKEN, 'memory'),
          readSecret(SECURE_DRIVE_BROKER_HANDLE, 'session'),
          AsyncStorage.getItem(GOOGLE_AUTH_META_KEY),
          AsyncStorage.getItem(GOOGLE_CLIENT_ID_KEY),
          readSecret(SECURE_GOOGLE_CLIENT_SECRET, 'memory'),
          AsyncStorage.getItem(SUPABASE_CONFIG_KEY),
          readSecret(SECURE_SUPABASE_ANON_KEY, 'session'),
          AsyncStorage.getItem(BATCH_QUEUE_KEY),
          AsyncStorage.getItem(BACKUP_HEALTH_KEY),
          AsyncStorage.getItem(AUTO_SYNC_DRIVE_KEY),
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

          const resolvedClientId = storedGoogleClientId || ENV_GOOGLE_CLIENT_ID;
          const resolvedClientSecret =
            storedGoogleClientSecret || process.env.EXPO_PUBLIC_GOOGLE_CLIENT_SECRET || '';
          if (storedGoogleClientId) {
            setGoogleClientIdState(storedGoogleClientId);
          }
          if (storedGoogleClientSecret) {
            setGoogleClientSecretState(storedGoogleClientSecret);
          }

          let parsedMeta: Partial<GoogleAuthSession> = {};
          if (rawGoogleMeta) {
            try {
              parsedMeta = JSON.parse(rawGoogleMeta) as Partial<GoogleAuthSession>;
            } catch {}
          }

          const hydratedSession: GoogleAuthSession = {
            accessToken: storedDriveToken || '',
            refreshToken: storedDriveRefreshToken || undefined,
            brokerSessionHandle: storedDriveBrokerHandle || undefined,
            expiresAt: parsedMeta.expiresAt,
            userEmail: parsedMeta.userEmail,
            connectedAt: parsedMeta.connectedAt,
          };

          const resolvedBrokerUrl = resolveGoogleOAuthBrokerUrl(
            ENV_GOOGLE_OAUTH_BROKER_URL,
            supabaseConfig.url
          );

          if (
            hydratedSession.accessToken ||
            hydratedSession.refreshToken ||
            hydratedSession.brokerSessionHandle
          ) {
            setGoogleAuthSessionState(hydratedSession);
            // Renovação proativa silenciosa em background se houver refresh_token ou broker handle
            if (
              (hydratedSession.refreshToken || hydratedSession.brokerSessionHandle) &&
              (resolvedClientId || resolvedBrokerUrl) &&
              !isGoogleAccessTokenFresh(hydratedSession)
            ) {
              ensureValidGoogleAccessToken({
                session: hydratedSession,
                clientId: resolvedClientId,
                clientSecret: resolvedClientSecret,
                brokerUrl: resolvedBrokerUrl,
                supabaseAnonKey: storedSupaKey || supabaseConfig.anonKey,
              })
                .then((res) => {
                  if (mounted && res.ok && res.refreshed) {
                    persistGoogleSession(res.session).catch(() => {});
                  }
                })
                .catch(() => {});
            }
          }

          if (rawSupa || storedSupaKey) {
            const parsedSupa = rawSupa
              ? (JSON.parse(rawSupa) as Partial<SupabaseSyncConfig>)
              : {};
            setSupabaseConfig((prev) => ({
              ...prev,
              ...parsedSupa,
              anonKey: storedSupaKey || parsedSupa.anonKey || prev.anonKey,
            }));
          }

          if (rawBatchQueue && batchQueueRef.current.getItems().length === 0) {
            try {
              const savedQueue = JSON.parse(rawBatchQueue) as BatchQueueItem[];
              if (Array.isArray(savedQueue) && savedQueue.length > 0) {
                batchQueueRef.current.hydrate(savedQueue);
              }
            } catch {}
          }
          if (rawBackupHealth) {
            try {
              const parsedHealth = JSON.parse(rawBackupHealth) as typeof DEFAULT_BACKUP_HEALTH_STATE;
              if (parsedHealth && typeof parsedHealth === 'object') {
                setBackupHealthRaw({
                  lastBackupAt: parsedHealth.lastBackupAt ?? null,
                  lastBackupMethod: parsedHealth.lastBackupMethod ?? null,
                  lastBackupItemCount: Number(parsedHealth.lastBackupItemCount) || 0,
                  itemsChangedSinceBackup: Number(parsedHealth.itemsChangedSinceBackup) || 0,
                });
              }
            } catch {}
          }
          if (rawAutoSyncDrive === '1') {
            setAutoSyncDriveOnOpenState(true);
          }
          batchHydratedRef.current = true;
        }
      } catch {
        batchHydratedRef.current = true;
      }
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

  const updateCollection = useCallback(
    async (collection: Collection) => {
      const updated = await offlineRepository.saveCollection({
        ...collection,
        updatedAt: new Date().toISOString(),
      });
      await refreshState();
      return updated;
    },
    [refreshState]
  );

  const collectReferencedHashes = useCallback(async () => {
    const latestItems = await offlineRepository.listAllItems();
    const refs = new Set<string>();
    for (const item of latestItems) {
      for (const m of item.media || []) {
        if (m.sha256) refs.add(m.sha256);
      }
    }
    for (const qItem of batchQueueRef.current.getItems()) {
      if (qItem.mediaAsset?.sha256) refs.add(qItem.mediaAsset.sha256);
    }
    return refs;
  }, []);

  const getStorageStats = useCallback(async () => {
    return getLocalMediaStorageStats();
  }, []);

  const cleanupUnusedMedia = useCallback(async () => {
    const refs = await collectReferencedHashes();
    return cleanupOrphanedMediaFiles(refs);
  }, [collectReferencedHashes]);

  const scheduleOrphanCleanup = useCallback(() => {
    collectReferencedHashes()
      .then((refs) => cleanupOrphanedMediaFiles(refs))
      .catch(() => {});
  }, [collectReferencedHashes]);

  const scheduleAutoSyncIfEnabled = useCallback(() => {
    if (!autoSyncDriveOnOpen) return;
    if (
      !googleAuthSession.accessToken &&
      !googleAuthSession.refreshToken &&
      !googleAuthSession.brokerSessionHandle
    ) {
      return;
    }
    cloudSyncManagerRef.current.scheduleDebouncedSync(() => syncWithDriveRef.current());
  }, [
    autoSyncDriveOnOpen,
    googleAuthSession.accessToken,
    googleAuthSession.refreshToken,
    googleAuthSession.brokerSessionHandle,
  ]);

  const deleteCollection = useCallback(
    async (collectionId: string) => {
      await offlineRepository.deleteCollection(collectionId);
      await refreshState();
      bumpBackupDirtyCount(1);
      scheduleOrphanCleanup();
      scheduleAutoSyncIfEnabled();
    },
    [refreshState, bumpBackupDirtyCount, scheduleOrphanCleanup, scheduleAutoSyncIfEnabled]
  );

  const updateCustomTemplate = useCallback(
    async (template: CollectionTemplate) => {
      const saved = await offlineRepository.saveCustomTemplate(template);
      await refreshState();
      scheduleAutoSyncIfEnabled();
      return saved;
    },
    [refreshState, scheduleAutoSyncIfEnabled]
  );

  const upsertItem = useCallback(
    async (item: CatalogItem) => {
      const saved = await offlineRepository.upsertItem(item);
      await refreshState();
      bumpBackupDirtyCount(1);
      scheduleOrphanCleanup();
      scheduleAutoSyncIfEnabled();
      return saved;
    },
    [refreshState, bumpBackupDirtyCount, scheduleOrphanCleanup, scheduleAutoSyncIfEnabled]
  );

  const bulkSaveItems = useCallback(
    async (items: CatalogItem[]) => {
      const saved = await offlineRepository.bulkUpsertItems(items);
      await refreshState();
      bumpBackupDirtyCount(saved.length);
      scheduleAutoSyncIfEnabled();
      return saved;
    },
    [refreshState, bumpBackupDirtyCount, scheduleAutoSyncIfEnabled]
  );

  const bulkUpdateItemsStatus = useCallback(
    async (itemIds: string[], status: ItemStatus) => {
      const idSet = new Set(itemIds);
      const now = new Date().toISOString();
      const targets = allItems
        .filter((i) => idSet.has(i.id))
        .map((i) => ({ ...i, status, updatedAt: now }));
      if (targets.length === 0) return 0;
      await offlineRepository.bulkUpsertItems(targets);
      await refreshState();
      bumpBackupDirtyCount(targets.length);
      scheduleAutoSyncIfEnabled();
      return targets.length;
    },
    [allItems, refreshState, bumpBackupDirtyCount, scheduleAutoSyncIfEnabled]
  );

  const bulkMoveItemsToCollection = useCallback(
    async (itemIds: string[], targetCollectionId: string) => {
      const targetCol = collections.find((c) => c.id === targetCollectionId);
      if (!targetCol) return 0;
      const idSet = new Set(itemIds);
      const now = new Date().toISOString();
      const targets = allItems
        .filter((i) => idSet.has(i.id) && i.collectionId !== targetCollectionId)
        .map((i) => ({
          ...i,
          collectionId: targetCollectionId,
          updatedAt: now,
        }));
      if (targets.length === 0) return 0;
      await offlineRepository.bulkUpsertItems(targets);
      await refreshState();
      bumpBackupDirtyCount(targets.length);
      scheduleAutoSyncIfEnabled();
      return targets.length;
    },
    [allItems, collections, refreshState, bumpBackupDirtyCount, scheduleAutoSyncIfEnabled]
  );

  const bulkDeleteItems = useCallback(
    async (itemIds: string[]) => {
      if (itemIds.length === 0) return 0;
      for (const id of itemIds) {
        await offlineRepository.deleteItem(id);
      }
      await refreshState();
      bumpBackupDirtyCount(itemIds.length);
      scheduleOrphanCleanup();
      scheduleAutoSyncIfEnabled();
      return itemIds.length;
    },
    [refreshState, bumpBackupDirtyCount, scheduleOrphanCleanup, scheduleAutoSyncIfEnabled]
  );

  const deleteItem = useCallback(
    async (itemId: string) => {
      await offlineRepository.deleteItem(itemId);
      await refreshState();
      bumpBackupDirtyCount(1);
      scheduleOrphanCleanup();
      scheduleAutoSyncIfEnabled();
    },
    [refreshState, bumpBackupDirtyCount, scheduleOrphanCleanup, scheduleAutoSyncIfEnabled]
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

  const setGoogleClientId = useCallback(async (clientId: string) => {
    setGoogleClientIdState(clientId);
    try {
      await AsyncStorage.setItem(GOOGLE_CLIENT_ID_KEY, clientId);
    } catch {}
  }, []);

  const setGoogleClientSecret = useCallback(async (clientSecret: string) => {
    setGoogleClientSecretState(clientSecret);
    await writeSecret(SECURE_GOOGLE_CLIENT_SECRET, clientSecret);
  }, []);

  const setDriveAccessToken = useCallback(
    async (token: string) => {
      await persistGoogleSession({
        ...googleAuthSession,
        accessToken: token,
        // Token manual não tem expiresAt conhecido, evita invalidação prematura
        expiresAt: token ? undefined : undefined,
      });
    },
    [googleAuthSession, persistGoogleSession]
  );

  const resolvedGoogleBrokerUrl = useMemo(
    () => resolveGoogleOAuthBrokerUrl(ENV_GOOGLE_OAUTH_BROKER_URL, supabaseConfig.url),
    [supabaseConfig.url]
  );

  const connectGoogleDriveOAuth = useCallback(async () => {
    const authRes = await authenticateWithGoogleDrive(googleClientId, {
      clientSecret: googleClientSecret,
      brokerUrl: resolvedGoogleBrokerUrl,
      supabaseAnonKey: supabaseConfig.anonKey,
    });
    if (authRes.ok && authRes.session) {
      // Preserva refreshToken / brokerSessionHandle anterior se o Google não devolveu um novo neste login
      const nextSession: GoogleAuthSession = {
        ...authRes.session,
        refreshToken: authRes.session.refreshToken || googleAuthSession.refreshToken,
        brokerSessionHandle:
          authRes.session.brokerSessionHandle || googleAuthSession.brokerSessionHandle,
      };
      await persistGoogleSession(nextSession);
    } else if (authRes.ok && authRes.accessToken) {
      await persistGoogleSession({
        ...googleAuthSession,
        accessToken: authRes.accessToken,
        expiresAt: authRes.expiresAt,
      });
    }
    return { ok: authRes.ok, message: authRes.message };
  }, [
    googleClientId,
    googleClientSecret,
    resolvedGoogleBrokerUrl,
    supabaseConfig.anonKey,
    googleAuthSession,
    persistGoogleSession,
  ]);

  const refreshGoogleDriveSession = useCallback(async () => {
    const res = await ensureValidGoogleAccessToken({
      session: googleAuthSession,
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      brokerUrl: resolvedGoogleBrokerUrl,
      supabaseAnonKey: supabaseConfig.anonKey,
      forceRefresh: true,
    });
    if (res.ok && res.accessToken) {
      await persistGoogleSession(res.session);
      return {
        ok: true,
        message: res.message || 'Sessão Google renovada com sucesso!',
      };
    }
    return {
      ok: false,
      message: res.message || 'Não foi possível renovar a sessão Google.',
    };
  }, [
    googleAuthSession,
    googleClientId,
    googleClientSecret,
    resolvedGoogleBrokerUrl,
    supabaseConfig.anonKey,
    persistGoogleSession,
  ]);

  const disconnectGoogleDrive = useCallback(async () => {
    cloudSyncManagerRef.current.cancelPendingSync();
    if (googleAuthSession.brokerSessionHandle && resolvedGoogleBrokerUrl) {
      await revokeGoogleBrokerSession(
        resolvedGoogleBrokerUrl,
        googleAuthSession.brokerSessionHandle,
        supabaseConfig.anonKey
      );
    }
    await persistGoogleSession({ accessToken: '' });
    cloudSyncManagerRef.current.markIdle(null);
  }, [
    googleAuthSession.brokerSessionHandle,
    resolvedGoogleBrokerUrl,
    supabaseConfig.anonKey,
    persistGoogleSession,
  ]);

  const updateSupabaseConfig = useCallback(async (patch: Partial<SupabaseSyncConfig>) => {
    setSupabaseConfig((prev) => {
      const next = { ...prev, ...patch };
      const { anonKey: secret, ...publicCfg } = next;
      AsyncStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(publicCfg)).catch(() => {});
      if (patch.anonKey !== undefined) {
        writeSecret(SECURE_SUPABASE_ANON_KEY, secret || '').catch(() => {});
      }
      return next;
    });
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
    await recordBackupSuccess('json', allItems.length);
    return JSON.stringify(payload, null, 2);
  }, [collections, customTemplates, allItems, recordBackupSuccess]);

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

  const exportBackupZip = useCallback(async () => {
    const tombstones = await offlineRepository.getTombstones();
    const payload = GoogleDriveSyncService.buildBackupPayload({
      collections,
      customTemplates,
      items: allItems,
      tombstones,
      deviceLabel: Platform.OS,
    });
    const res = await exportFullZipBackup(payload);
    await recordBackupSuccess('zip', res.itemsCount);
    return res;
  }, [collections, customTemplates, allItems, recordBackupSuccess]);

  const importBackupZip = useCallback(
    async (zipBytes: Uint8Array) => {
      const tombstones = await offlineRepository.getTombstones();
      const localPayload = GoogleDriveSyncService.buildBackupPayload({
        collections,
        customTemplates,
        items: allItems,
        tombstones,
        deviceLabel: Platform.OS,
      });
      const res = await importFullZipBackup(zipBytes, localPayload);
      await offlineRepository.applyMergedSnapshot({
        collections: res.merged.collections,
        customTemplates: res.merged.customTemplates,
        items: res.merged.items,
        tombstones: res.merged.tombstones,
      });
      await refreshState();
      return {
        itemsCount: res.itemsCount,
        collectionsCount: res.collectionsCount,
        conflictsResolved: res.conflictsResolved,
        photosRestored: res.photosRestored,
      };
    },
    [collections, customTemplates, allItems, refreshState]
  );

  const syncWithDrive = useCallback(async () => {
    return cloudSyncManagerRef.current.runExclusive(async () => {
      try {
        const executeSyncWithToken = async (tokenToUse: string) => {
          const tombstones = await offlineRepository.getTombstones();
          const localPayload = GoogleDriveSyncService.buildBackupPayload({
            collections,
            customTemplates,
            items: allItems,
            tombstones,
            deviceLabel: Platform.OS,
          });

          const localAssetsByHash = new Map<string, ItemMediaAsset>();
          for (const item of allItems) {
            for (const asset of item.media || []) {
              if (asset.sha256 && !localAssetsByHash.has(asset.sha256)) {
                localAssetsByHash.set(asset.sha256, asset);
              }
            }
          }

          return GoogleDriveSyncService.syncWithGoogleDrive(tokenToUse, localPayload, {
            uploadPhotoFn: async (sha256, photosFolderId) => {
              const localAsset = localAssetsByHash.get(sha256);
              if (!localAsset) return null;
              const b64 = await readStoredMediaBase64(localAsset);
              if (!b64) return null;
              return GoogleDriveSyncService.uploadPhotoBase64(
                tokenToUse,
                photosFolderId,
                sha256,
                b64,
                localAsset.mimeType || 'image/jpeg'
              );
            },
            downloadPhotoFn: async (entry) => {
              if (!entry.driveFileId) return null;
              const b64 = await GoogleDriveSyncService.downloadPhotoBase64(
                tokenToUse,
                entry.driveFileId
              );
              return storeRestoredMediaBase64(entry.sha256, b64, {
                mimeType: entry.mimeType || 'image/jpeg',
                driveFileId: entry.driveFileId,
              });
            },
          });
        };

        // 1. Garante token válido (Broker handle na Web ou refresh_token PKCE no Android)
        const ensured = await ensureValidGoogleAccessToken({
          session: googleAuthSession,
          clientId: googleClientId,
          clientSecret: googleClientSecret,
          brokerUrl: resolvedGoogleBrokerUrl,
          supabaseAnonKey: supabaseConfig.anonKey,
        });

        if (!ensured.ok || !ensured.accessToken) {
          return {
            ok: false,
            message:
              ensured.message ||
              'Conecte sua conta Google ou informe um token OAuth válido antes de sincronizar.',
          };
        }

        let activeSession = ensured.session;
        if (ensured.refreshed) {
          await persistGoogleSession(activeSession);
        }

        let res;
        try {
          res = await executeSyncWithToken(ensured.accessToken);
        } catch (firstErr) {
          const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
          // 2. Se o Drive responder 401 (token expirado/revogado no servidor), tenta 1 renovação forçada automática
          if (msg.includes('(401)')) {
            const retriedAuth = await ensureValidGoogleAccessToken({
              session: activeSession,
              clientId: googleClientId,
              clientSecret: googleClientSecret,
              brokerUrl: resolvedGoogleBrokerUrl,
              supabaseAnonKey: supabaseConfig.anonKey,
              forceRefresh: true,
            });
            if (retriedAuth.ok && retriedAuth.accessToken) {
              activeSession = retriedAuth.session;
              await persistGoogleSession(activeSession);
              res = await executeSyncWithToken(retriedAuth.accessToken);
            } else {
              return {
                ok: false,
                message:
                  retriedAuth.message ||
                  'Sessão Google expirada (401). Toque em "Reconectar Google".',
              };
            }
          } else {
            throw firstErr;
          }
        }

        if (res.ok && res.mergeResult?.hasLocalChangesToApply) {
          await offlineRepository.applyMergedSnapshot({
            collections: res.mergeResult.merged.collections,
            customTemplates: res.mergeResult.merged.customTemplates,
            items: res.mergeResult.merged.items,
            tombstones: res.mergeResult.merged.tombstones,
          });
          await refreshState();
        }
        if (res.ok) {
          await recordBackupSuccess(
            'drive',
            res.mergeResult?.merged.items.length ?? allItems.length
          );
        }
        return { ok: res.ok, message: res.message };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Erro ao sincronizar com Google Drive.',
        };
      }
    });
  }, [
    collections,
    customTemplates,
    allItems,
    googleAuthSession,
    googleClientId,
    googleClientSecret,
    resolvedGoogleBrokerUrl,
    supabaseConfig.anonKey,
    persistGoogleSession,
    refreshState,
    recordBackupSuccess,
  ]);

  useEffect(() => {
    syncWithDriveRef.current = syncWithDrive;
  }, [syncWithDrive]);

  const deleteCloudDriveBackup = useCallback(async () => {
    cloudSyncManagerRef.current.cancelPendingSync();
    try {
      const ensured = await ensureValidGoogleAccessToken({
        session: googleAuthSession,
        clientId: googleClientId,
        clientSecret: googleClientSecret,
        brokerUrl: resolvedGoogleBrokerUrl,
        supabaseAnonKey: supabaseConfig.anonKey,
      });
      if (!ensured.ok || !ensured.accessToken) {
        return {
          ok: false,
          deletedCount: 0,
          message:
            ensured.message || 'Conecte sua conta Google antes de excluir o backup remoto.',
        };
      }
      if (ensured.refreshed) {
        await persistGoogleSession(ensured.session);
      }
      const res = await GoogleDriveSyncService.deleteCloudBackup(ensured.accessToken);
      if (res.ok) {
        cloudSyncManagerRef.current.markIdle('Backup remoto removido do Google Drive.');
      }
      return res;
    } catch (err) {
      return {
        ok: false,
        deletedCount: 0,
        message:
          err instanceof Error ? err.message : 'Falha ao excluir backup remoto no Google Drive.',
      };
    }
  }, [
    googleAuthSession,
    googleClientId,
    googleClientSecret,
    resolvedGoogleBrokerUrl,
    supabaseConfig.anonKey,
    persistGoogleSession,
  ]);

  useEffect(() => {
    if (!ready || !autoSyncDriveOnOpen) return;
    if (
      !googleAuthSession.accessToken &&
      !googleAuthSession.refreshToken &&
      !googleAuthSession.brokerSessionHandle
    ) {
      return;
    }
    if (!autoSyncedOnOpenRef.current) {
      autoSyncedOnOpenRef.current = true;
      syncWithDriveRef.current().catch(() => {});
    }
    return cloudSyncManagerRef.current.attachLifecycleListeners(() => {
      syncWithDriveRef.current().catch(() => {});
    });
  }, [
    ready,
    autoSyncDriveOnOpen,
    googleAuthSession.accessToken,
    googleAuthSession.refreshToken,
    googleAuthSession.brokerSessionHandle,
  ]);

  const syncWithSupabase = useCallback(async () => {
    try {
      const tombstones = await offlineRepository.getTombstones();
      const localPayload = GoogleDriveSyncService.buildBackupPayload({
        collections,
        customTemplates,
        items: allItems,
        tombstones,
        deviceLabel: Platform.OS,
      });
      const res = await SupabaseSyncService.syncWithSupabase(supabaseConfig, localPayload);
      if (res.ok && res.mergeResult?.hasLocalChangesToApply) {
        await offlineRepository.applyMergedSnapshot({
          collections: res.mergeResult.merged.collections,
          customTemplates: res.mergeResult.merged.customTemplates,
          items: res.mergeResult.merged.items,
          tombstones: res.mergeResult.merged.tombstones,
        });
        await refreshState();
      }
      if (res.ok) {
        await recordBackupSuccess(
          'supabase',
          res.mergeResult?.merged.items.length ?? allItems.length
        );
      }
      return { ok: res.ok, message: res.message };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Erro ao sincronizar com Supabase.',
      };
    }
  }, [collections, customTemplates, allItems, supabaseConfig, refreshState, recordBackupSuccess]);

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

  useEffect(() => {
    if (!ready || !appUpdateService.shouldAutoPromptForUpdates()) return;
    const timer = setTimeout(() => {
      void checkForUpdates(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, [ready, checkForUpdates]);

  const effectiveAiConfig = useMemo<AiProviderConfig>(() => {
    const derivedProxyUrl = resolveSupabaseVisionProxyUrl(
      aiConfig.supabaseProxyUrl,
      supabaseConfig.url
    );
    return {
      ...aiConfig,
      useSupabaseProxy: aiConfig.useSupabaseProxy ?? true,
      offlineFallback: aiConfig.offlineFallback ?? true,
      supabaseProxyUrl: derivedProxyUrl || undefined,
      supabaseAnonKey: aiConfig.supabaseAnonKey || supabaseConfig.anonKey || undefined,
    };
  }, [aiConfig, supabaseConfig.url, supabaseConfig.anonKey]);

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
      aiConfig: effectiveAiConfig,
      googleClientId,
      googleClientSecret,
      googleAuthSession,
      driveAccessToken,
      supabaseConfig,
      batchQueue: batchQueueRef.current,
      batchItems,
      batchProgress,
      backupHealth,
      autoSyncDriveOnOpen,
      pendingShelfFilter,
      requestShelfFilter,
      clearPendingShelfFilter,
      setAutoSyncDriveOnOpen,
      refreshState,
      setActiveCollection,
      createCollection,
      updateCollection,
      deleteCollection,
      updateCustomTemplate,
      upsertItem,
      bulkSaveItems,
      bulkUpdateItemsStatus,
      bulkMoveItemsToCollection,
      bulkDeleteItems,
      deleteItem,
      updateAiConfig,
      setGoogleClientId,
      setGoogleClientSecret,
      setDriveAccessToken,
      connectGoogleDriveOAuth,
      refreshGoogleDriveSession,
      disconnectGoogleDrive,
      updateSupabaseConfig,
      exportBackupJson,
      importBackupJson,
      exportBackupZip,
      importBackupZip,
      syncWithDrive,
      deleteCloudDriveBackup,
      syncStatus,
      lastSyncAt,
      lastSyncMessage,
      syncWithSupabase,
      getStorageStats,
      cleanupUnusedMedia,
      seedDemoBeverageCans,
      updateInfo,
      updateModalVisible,
      setUpdateModalVisible,
      checkForUpdates,
      dismissUpdate,
      quickSearchVisible,
      openQuickSearch,
      closeQuickSearch,
      onboardingVisible,
      openOnboarding,
      closeOnboarding,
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
      effectiveAiConfig,
      googleClientId,
      googleClientSecret,
      googleAuthSession,
      driveAccessToken,
      supabaseConfig,
      batchItems,
      batchProgress,
      backupHealth,
      autoSyncDriveOnOpen,
      pendingShelfFilter,
      requestShelfFilter,
      clearPendingShelfFilter,
      setAutoSyncDriveOnOpen,
      refreshState,
      setActiveCollection,
      createCollection,
      updateCollection,
      deleteCollection,
      updateCustomTemplate,
      upsertItem,
      bulkSaveItems,
      bulkUpdateItemsStatus,
      bulkMoveItemsToCollection,
      bulkDeleteItems,
      deleteItem,
      updateAiConfig,
      setGoogleClientId,
      setGoogleClientSecret,
      setDriveAccessToken,
      connectGoogleDriveOAuth,
      refreshGoogleDriveSession,
      disconnectGoogleDrive,
      updateSupabaseConfig,
      exportBackupJson,
      importBackupJson,
      exportBackupZip,
      importBackupZip,
      syncWithDrive,
      deleteCloudDriveBackup,
      syncStatus,
      lastSyncAt,
      lastSyncMessage,
      syncWithSupabase,
      getStorageStats,
      cleanupUnusedMedia,
      seedDemoBeverageCans,
      updateInfo,
      updateModalVisible,
      setUpdateModalVisible,
      checkForUpdates,
      dismissUpdate,
      quickSearchVisible,
      openQuickSearch,
      closeQuickSearch,
      onboardingVisible,
      openOnboarding,
      closeOnboarding,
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
