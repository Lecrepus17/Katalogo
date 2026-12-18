import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { ItemMediaAsset } from '../../types/collection';

const FULL_MAX_WIDTH = 1280;
const FULL_COMPRESS = 0.8;
const THUMB_MAX_WIDTH = 320;
const THUMB_COMPRESS = 0.72;

const IDB_NAME = 'katalogo_media_db';
const IDB_STORE = 'images';

export interface ProcessedImageResult {
  asset: ItemMediaAsset;
  /** Base64 da imagem otimizada pronta para envio à IA Vision sem reler do disco */
  visionBase64: string;
  deduplicatedFromExisting: boolean;
}

// Fallback em memória quando IndexedDB não está disponível (ex.: Node.js/JSDOM test runner)
const webMemoryMediaCache = new Map<string, { fullDataUri: string; thumbDataUri: string }>();

function getNativeBaseDir(): string {
  const base = FileSystem.documentDirectory || FileSystem.cacheDirectory || 'file:///tmp/';
  return base.endsWith('/') ? `${base}katalogo_media/` : `${base}/katalogo_media/`;
}

async function ensureNativeDirectories(): Promise<{ fullDir: string; thumbDir: string }> {
  const base = getNativeBaseDir();
  const fullDir = `${base}full/`;
  const thumbDir = `${base}thumbs/`;
  try {
    await FileSystem.makeDirectoryAsync(fullDir, { intermediates: true });
    await FileSystem.makeDirectoryAsync(thumbDir, { intermediates: true });
  } catch {
    // Diretório já existe
  }
  return { fullDir, thumbDir };
}

function openWebMediaDb(): Promise<IDBDatabase | null> {
  if (Platform.OS !== 'web' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'sha256' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveToWebMediaStore(
  sha256: string,
  fullDataUri: string,
  thumbDataUri: string
): Promise<boolean> {
  webMemoryMediaCache.set(sha256, { fullDataUri, thumbDataUri });
  const db = await openWebMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({
        sha256,
        fullDataUri,
        thumbDataUri,
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function readFromWebMediaStore(
  sha256: string
): Promise<{ fullDataUri: string; thumbDataUri: string } | null> {
  const cached = webMemoryMediaCache.get(sha256);
  if (cached) return cached;

  const db = await openWebMediaDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(sha256);
      req.onsuccess = () => {
        const result = req.result as
          | { sha256: string; fullDataUri: string; thumbDataUri: string }
          | undefined;
        if (result) {
          webMemoryMediaCache.set(sha256, {
            fullDataUri: result.fullDataUri,
            thumbDataUri: result.thumbDataUri,
          });
          resolve({
            fullDataUri: result.fullDataUri,
            thumbDataUri: result.thumbDataUri,
          });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function clearWebMediaMemoryCache(): void {
  webMemoryMediaCache.clear();
}

export async function computeBase64Sha256(base64Payload: string): Promise<string> {
  const clean = base64Payload.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, clean);
}

/**
 * Processa uma foto selecionada ou capturada:
 * 1. Redimensiona imagem principal (<= 1280px JPEG) e gera thumbnail leve (<= 320px JPEG)
 * 2. Calcula SHA-256 determinístico para deduplicação de arquivo e sync incremental
 * 3. Armazena no filesystem nativo (Android/iOS) ou IndexedDB (Web PWA)
 */
export async function processAndStoreImage(
  sourceUri: string,
  options?: { isPrimary?: boolean; providedBase64?: string }
): Promise<ProcessedImageResult> {
  const now = new Date().toISOString();

  const fullResult = await ImageManipulator.manipulateAsync(
    sourceUri,
    [{ resize: { width: FULL_MAX_WIDTH } }],
    {
      compress: FULL_COMPRESS,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    }
  );

  const thumbResult = await ImageManipulator.manipulateAsync(
    fullResult.uri || sourceUri,
    [{ resize: { width: THUMB_MAX_WIDTH } }],
    {
      compress: THUMB_COMPRESS,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    }
  );

  const visionBase64 =
    fullResult.base64 ||
    options?.providedBase64?.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '') ||
    '';
  const thumbBase64 = thumbResult.base64 || visionBase64;
  const hashInput = visionBase64 || `${sourceUri}:${fullResult.width}x${fullResult.height}`;
  const sha256 = await computeBase64Sha256(hashInput);
  const byteSize = Math.round((visionBase64.length * 3) / 4);

  if (Platform.OS === 'web') {
    const existing = await readFromWebMediaStore(sha256);
    const fullDataUri = existing?.fullDataUri || `data:image/jpeg;base64,${visionBase64}`;
    const thumbDataUri = existing?.thumbDataUri || `data:image/jpeg;base64,${thumbBase64}`;
    if (!existing) {
      await saveToWebMediaStore(sha256, fullDataUri, thumbDataUri);
    }

    return {
      asset: {
        id: `media_${sha256.slice(0, 12)}`,
        sha256,
        uri: `idb://full/${sha256}`,
        thumbnailUri: thumbDataUri,
        mimeType: 'image/jpeg',
        width: fullResult.width,
        height: fullResult.height,
        byteSize,
        isPrimary: options?.isPrimary ?? true,
        createdAt: now,
      },
      visionBase64,
      deduplicatedFromExisting: Boolean(existing),
    };
  }

  // Nativo (Android / iOS)
  const { fullDir, thumbDir } = await ensureNativeDirectories();
  const targetFullUri = `${fullDir}${sha256}.jpg`;
  const targetThumbUri = `${thumbDir}${sha256}_thumb.jpg`;

  const fullInfo = await FileSystem.getInfoAsync(targetFullUri);
  const thumbInfo = await FileSystem.getInfoAsync(targetThumbUri);
  const deduplicated = Boolean(fullInfo.exists && thumbInfo.exists);

  if (!fullInfo.exists) {
    if (fullResult.uri) {
      await FileSystem.copyAsync({ from: fullResult.uri, to: targetFullUri });
    } else if (visionBase64) {
      await FileSystem.writeAsStringAsync(targetFullUri, visionBase64, {
        encoding: FileSystem.EncodingType?.Base64 || 'base64',
      });
    }
  }

  if (!thumbInfo.exists) {
    if (thumbResult.uri) {
      await FileSystem.copyAsync({ from: thumbResult.uri, to: targetThumbUri });
    } else if (thumbBase64) {
      await FileSystem.writeAsStringAsync(targetThumbUri, thumbBase64, {
        encoding: FileSystem.EncodingType?.Base64 || 'base64',
      });
    }
  }

  return {
    asset: {
      id: `media_${sha256.slice(0, 12)}`,
      sha256,
      uri: targetFullUri,
      thumbnailUri: targetThumbUri,
      mimeType: 'image/jpeg',
      width: fullResult.width,
      height: fullResult.height,
      byteSize,
      isPrimary: options?.isPrimary ?? true,
      createdAt: now,
    },
    visionBase64,
    deduplicatedFromExisting: deduplicated,
  };
}

/**
 * Resolve a URI exibível de um ItemMediaAsset (suporta file:// nativo, data:, http:, e idb:// no Web PWA).
 */
export async function resolveMediaDisplayUri(
  asset: ItemMediaAsset,
  preferThumbnail = false
): Promise<string> {
  const candidate = preferThumbnail ? asset.thumbnailUri || asset.uri : asset.uri || asset.thumbnailUri;
  if (!candidate) return '';

  if (candidate.startsWith('idb://') && Platform.OS === 'web') {
    const stored = await readFromWebMediaStore(asset.sha256);
    if (stored) {
      return preferThumbnail ? stored.thumbDataUri : stored.fullDataUri;
    }
    return asset.thumbnailUri || '';
  }

  return candidate;
}

/**
 * Lê o conteúdo base64 de uma imagem armazenada para envio a APIs Vision ou upload incremental no Google Drive.
 */
export async function readStoredMediaBase64(asset: ItemMediaAsset): Promise<string | null> {
  if (Platform.OS === 'web') {
    const stored = await readFromWebMediaStore(asset.sha256);
    const dataUri = stored?.fullDataUri || asset.uri || asset.thumbnailUri;
    if (!dataUri) return null;
    if (dataUri.startsWith('data:')) {
      return dataUri.split(',')[1] || null;
    }
    return null;
  }

  try {
    const targetUri = asset.uri || asset.thumbnailUri;
    if (!targetUri) return null;
    const info = await FileSystem.getInfoAsync(targetUri);
    if (!info.exists) return null;
    return await FileSystem.readAsStringAsync(targetUri, {
      encoding: FileSystem.EncodingType?.Base64 || 'base64',
    });
  } catch {
    return null;
  }
}

/**
 * Verifica se a mídia identificada pelo hash SHA-256 já está armazenada localmente.
 */
export async function hasLocalMedia(
  sha256: string,
  asset?: Pick<ItemMediaAsset, 'uri' | 'thumbnailUri'>
): Promise<boolean> {
  if (!sha256) return false;
  if (Platform.OS === 'web') {
    const stored = await readFromWebMediaStore(sha256);
    return Boolean(stored?.fullDataUri);
  }

  try {
    const { fullDir } = await ensureNativeDirectories();
    const candidate =
      asset?.uri && asset.uri.startsWith('file://') ? asset.uri : `${fullDir}${sha256}.jpg`;
    const info = await FileSystem.getInfoAsync(candidate);
    return Boolean(info.exists);
  } catch {
    return false;
  }
}

/**
 * Restaura localmente uma foto obtida de um backup `.zip`, Google Drive ou Supabase a partir do seu Base64,
 * mantendo o armazenamento desacoplado por SHA-256 (IndexedDB na Web / Filesystem no Android & iOS).
 */
export async function storeRestoredMediaBase64(
  sha256: string,
  base64Payload: string,
  options?: {
    mimeType?: string;
    isPrimary?: boolean;
    driveFileId?: string;
    createdAt?: string;
  }
): Promise<ItemMediaAsset> {
  const mimeType = options?.mimeType || 'image/jpeg';
  const cleanBase64 = base64Payload
    .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
    .replace(/[\r\n\s]+/g, '');
  const resolvedSha = sha256 || (await computeBase64Sha256(cleanBase64));
  const byteSize = Math.round((cleanBase64.length * 3) / 4);
  const createdAt = options?.createdAt || new Date().toISOString();

  if (Platform.OS === 'web') {
    const existing = await readFromWebMediaStore(resolvedSha);
    const fullDataUri = existing?.fullDataUri || `data:${mimeType};base64,${cleanBase64}`;
    const thumbDataUri = existing?.thumbDataUri || fullDataUri;
    if (!existing) {
      await saveToWebMediaStore(resolvedSha, fullDataUri, thumbDataUri);
    }

    return {
      id: `media_${resolvedSha.slice(0, 12)}`,
      sha256: resolvedSha,
      uri: `idb://full/${resolvedSha}`,
      thumbnailUri: thumbDataUri,
      mimeType,
      byteSize,
      isPrimary: options?.isPrimary ?? true,
      driveFileId: options?.driveFileId,
      createdAt,
    };
  }

  const { fullDir, thumbDir } = await ensureNativeDirectories();
  const targetFullUri = `${fullDir}${resolvedSha}.jpg`;
  const targetThumbUri = `${thumbDir}${resolvedSha}_thumb.jpg`;

  const [fullInfo, thumbInfo] = await Promise.all([
    FileSystem.getInfoAsync(targetFullUri),
    FileSystem.getInfoAsync(targetThumbUri),
  ]);

  if (!fullInfo.exists && cleanBase64) {
    await FileSystem.writeAsStringAsync(targetFullUri, cleanBase64, {
      encoding: FileSystem.EncodingType?.Base64 || 'base64',
    });
  }
  if (!thumbInfo.exists && cleanBase64) {
    await FileSystem.writeAsStringAsync(targetThumbUri, cleanBase64, {
      encoding: FileSystem.EncodingType?.Base64 || 'base64',
    });
  }

  return {
    id: `media_${resolvedSha.slice(0, 12)}`,
    sha256: resolvedSha,
    uri: targetFullUri,
    thumbnailUri: targetThumbUri,
    mimeType,
    byteSize,
    isPrimary: options?.isPrimary ?? true,
    driveFileId: options?.driveFileId,
    createdAt,
  };
}
