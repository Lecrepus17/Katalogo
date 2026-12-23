import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { ItemMediaAsset } from '../../types/collection';

const FULL_MAX_DIMENSION = 2048;
const FULL_COMPRESS = 0.9;
const THUMB_MAX_WIDTH = 640;
const THUMB_COMPRESS = 0.8;
const VISION_MAX_DIMENSION = 1024;
const VISION_COMPRESS = 0.78;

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
 * 1. Preserva a imagem principal em alta resolução (<= 2048px JPEG, qualidade 0.9), gera thumbnail nítida (<= 640px JPEG) e cópia leve para envio à IA Vision (<= 1024px JPEG)
 * 2. Calcula SHA-256 determinístico da foto em alta resolução para deduplicação de arquivo e sync incremental
 * 3. Armazena no filesystem nativo (Android/iOS) ou IndexedDB (Web PWA)
 */
export async function processAndStoreImage(
  sourceUri: string,
  options?: {
    isPrimary?: boolean;
    providedBase64?: string;
    sourceWidth?: number;
    sourceHeight?: number;
  }
): Promise<ProcessedImageResult> {
  const now = new Date().toISOString();

  const sourceWidth = options?.sourceWidth;
  const sourceHeight = options?.sourceHeight;
  let fullActions: ImageManipulator.Action[];
  if (
    typeof sourceWidth === 'number' &&
    sourceWidth > 0 &&
    typeof sourceHeight === 'number' &&
    sourceHeight > 0
  ) {
    if (Math.max(sourceWidth, sourceHeight) <= FULL_MAX_DIMENSION) {
      fullActions = [];
    } else if (sourceHeight > sourceWidth) {
      fullActions = [{ resize: { height: FULL_MAX_DIMENSION } }];
    } else {
      fullActions = [{ resize: { width: FULL_MAX_DIMENSION } }];
    }
  } else {
    fullActions = [{ resize: { width: FULL_MAX_DIMENSION } }];
  }

  const fullResult = await ImageManipulator.manipulateAsync(
    sourceUri,
    fullActions,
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

  const isPortrait =
    fullResult.height && fullResult.width
      ? fullResult.height > fullResult.width
      : typeof sourceHeight === 'number' && typeof sourceWidth === 'number'
      ? sourceHeight > sourceWidth
      : false;
  const visionActions: ImageManipulator.Action[] = isPortrait
    ? [{ resize: { height: VISION_MAX_DIMENSION } }]
    : [{ resize: { width: VISION_MAX_DIMENSION } }];

  const visionResult = await ImageManipulator.manipulateAsync(
    fullResult.uri || sourceUri,
    visionActions,
    {
      compress: VISION_COMPRESS,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    }
  );

  const fullBase64 =
    fullResult.base64 ||
    options?.providedBase64?.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '') ||
    '';
  const visionBase64 = visionResult.base64 || fullBase64;
  const thumbBase64 = thumbResult.base64 || fullBase64;
  const hashInput = fullBase64 || `${sourceUri}:${fullResult.width}x${fullResult.height}`;
  const sha256 = await computeBase64Sha256(hashInput);
  const byteSize = Math.round((fullBase64.length * 3) / 4);

  if (Platform.OS === 'web') {
    const existing = await readFromWebMediaStore(sha256);
    const fullDataUri = existing?.fullDataUri || `data:image/jpeg;base64,${fullBase64}`;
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
    } else if (fullBase64) {
      await FileSystem.writeAsStringAsync(targetFullUri, fullBase64, {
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

  // Remove arquivos temporários criados pelo ImageManipulator no cache nativo
  const keepUris = new Set([sourceUri, targetFullUri, targetThumbUri]);
  const tempUris = Array.from(
    new Set([fullResult.uri, thumbResult.uri, visionResult.uri].filter(Boolean) as string[])
  ).filter((uri) => !keepUris.has(uri));
  await Promise.all(
    tempUris.map((tmpUri) => FileSystem.deleteAsync(tmpUri, { idempotent: true }).catch(() => {}))
  );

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

const PRINT_MAX_WIDTH = 280;
const PRINT_COMPRESS = 0.68;
const PRINT_MAX_RAW_BYTES = 40 * 1024;

function sanitizeImageDataUri(uri: string): string {
  const trimmed = uri.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx < 0) return trimmed.replace(/[\r\n\s]+/g, '');
  const header = trimmed.slice(0, commaIdx + 1);
  const payload = trimmed.slice(commaIdx + 1).replace(/[\r\n\s]+/g, '');
  return `${header}${payload}`;
}

function inferImageMimeType(uri: string, fallback?: string): string {
  const lower = uri.toLowerCase().split('?')[0];
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (fallback && fallback.toLowerCase().startsWith('image/')) return fallback;
  return 'image/jpeg';
}

/**
 * Converte uma imagem para Data URI (`data:image/...;base64,...`) pronta para
 * incorporação segura em HTML de impressão/PDF (especialmente no WebView Android do expo-print,
 * onde URIs `file://` são bloqueadas).
 */
export async function readMediaDataUriForPrint(
  asset: ItemMediaAsset,
  options?: { maxWidth?: number; compress?: number; maxRawBytes?: number }
): Promise<string | null> {
  const maxWidth = options?.maxWidth ?? PRINT_MAX_WIDTH;
  const compress = options?.compress ?? PRINT_COMPRESS;
  const maxRawBytes = options?.maxRawBytes ?? PRINT_MAX_RAW_BYTES;

  const directCandidates = [asset.thumbnailUri, asset.uri];
  for (const candidate of directCandidates) {
    if (candidate && candidate.startsWith('data:image/')) {
      return sanitizeImageDataUri(candidate);
    }
  }
  for (const candidate of directCandidates) {
    if (candidate && (candidate.startsWith('https://') || candidate.startsWith('http://'))) {
      return candidate;
    }
  }

  if (Platform.OS === 'web') {
    if (!asset.sha256) return null;
    const stored = await readFromWebMediaStore(asset.sha256);
    const dataUri = stored?.thumbDataUri || stored?.fullDataUri || '';
    return dataUri.startsWith('data:image/') ? sanitizeImageDataUri(dataUri) : null;
  }

  const base = getNativeBaseDir();
  const thumbDir = `${base}thumbs/`;
  const fullDir = `${base}full/`;

  const rawCandidates: Array<{ uri?: string; isThumb: boolean }> = [
    { uri: asset.thumbnailUri, isThumb: true },
    { uri: asset.sha256 ? `${thumbDir}${asset.sha256}_thumb.jpg` : undefined, isThumb: true },
    { uri: asset.uri, isThumb: false },
    { uri: asset.sha256 ? `${fullDir}${asset.sha256}.jpg` : undefined, isThumb: false },
  ];

  const seen = new Set<string>();
  const candidates: Array<{ uri: string; isThumb: boolean }> = [];
  for (const entry of rawCandidates) {
    const uri = entry.uri?.trim();
    if (!uri || uri.startsWith('idb://') || seen.has(uri)) continue;
    seen.add(uri);
    candidates.push({ uri, isThumb: entry.isThumb });
  }

  let chosen: { uri: string; isThumb: boolean; size?: number } | null = null;
  for (const candidate of candidates) {
    try {
      const info = await FileSystem.getInfoAsync(candidate.uri);
      if (info.exists && !info.isDirectory) {
        chosen = {
          uri: candidate.uri,
          isThumb: candidate.isThumb,
          size: typeof info.size === 'number' ? info.size : undefined,
        };
        break;
      }
    } catch {
      // Tenta próximo candidato
    }
  }

  if (!chosen) return null;

  const shouldResize =
    !chosen.isThumb || (typeof chosen.size === 'number' && chosen.size > maxRawBytes);

  if (shouldResize) {
    let manipulatedUri: string | undefined;
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        chosen.uri,
        [{ resize: { width: maxWidth } }],
        {
          compress,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        }
      );
      manipulatedUri = manipulated?.uri;
      const cleanResized = (manipulated?.base64 || '').replace(/[\r\n\s]+/g, '');
      if (cleanResized) {
        return `data:image/jpeg;base64,${cleanResized}`;
      }
    } catch {
      // Segue para leitura direta como fallback
    } finally {
      if (manipulatedUri && manipulatedUri !== chosen.uri) {
        await FileSystem.deleteAsync(manipulatedUri, { idempotent: true }).catch(() => {});
      }
    }
  }

  try {
    const rawContent = await FileSystem.readAsStringAsync(chosen.uri, {
      encoding: FileSystem.EncodingType?.Base64 || 'base64',
    });
    const clean = (rawContent || '').replace(/[\r\n\s]+/g, '');
    if (!clean) return null;
    if (clean.startsWith('data:image/')) {
      return sanitizeImageDataUri(clean);
    }
    return `data:${inferImageMimeType(chosen.uri, asset.mimeType)};base64,${clean}`;
  } catch {
    return null;
  }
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
    let generatedThumb = false;
    try {
      const thumbRes = await ImageManipulator.manipulateAsync(
        targetFullUri,
        [{ resize: { width: THUMB_MAX_WIDTH } }],
        {
          compress: THUMB_COMPRESS,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: false,
        }
      );
      if (thumbRes?.uri) {
        await FileSystem.copyAsync({ from: thumbRes.uri, to: targetThumbUri });
        generatedThumb = true;
        if (thumbRes.uri !== targetFullUri && thumbRes.uri !== targetThumbUri) {
          await FileSystem.deleteAsync(thumbRes.uri, { idempotent: true }).catch(() => {});
        }
      }
    } catch {
      generatedThumb = false;
    }

    if (!generatedThumb) {
      await FileSystem.writeAsStringAsync(targetThumbUri, cleanBase64, {
        encoding: FileSystem.EncodingType?.Base64 || 'base64',
      });
    }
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

export interface LocalMediaStorageStats {
  fullCount: number;
  thumbCount: number;
  totalBytes: number;
}

export interface CleanupOrphanedMediaResult {
  removedFiles: number;
  freedBytes: number;
}

/**
 * Calcula estatísticas de uso de armazenamento das fotos locais (Android/iOS Filesystem ou cache Web).
 */
export async function getLocalMediaStorageStats(): Promise<LocalMediaStorageStats> {
  if (Platform.OS === 'web') {
    let totalBytes = 0;
    for (const entry of webMemoryMediaCache.values()) {
      const fullPayload = entry.fullDataUri.split(',')[1] || '';
      const thumbPayload = entry.thumbDataUri.split(',')[1] || '';
      totalBytes += Math.round(((fullPayload.length + thumbPayload.length) * 3) / 4);
    }
    return {
      fullCount: webMemoryMediaCache.size,
      thumbCount: webMemoryMediaCache.size,
      totalBytes,
    };
  }

  const { fullDir, thumbDir } = await ensureNativeDirectories();
  let fullCount = 0;
  let thumbCount = 0;
  let totalBytes = 0;

  try {
    const fullFiles = await FileSystem.readDirectoryAsync(fullDir);
    for (const name of fullFiles) {
      const info = await FileSystem.getInfoAsync(`${fullDir}${name}`);
      if (info.exists && !info.isDirectory) {
        fullCount++;
        totalBytes += typeof info.size === 'number' ? info.size : 0;
      }
    }
  } catch {}

  try {
    const thumbFiles = await FileSystem.readDirectoryAsync(thumbDir);
    for (const name of thumbFiles) {
      const info = await FileSystem.getInfoAsync(`${thumbDir}${name}`);
      if (info.exists && !info.isDirectory) {
        thumbCount++;
        totalBytes += typeof info.size === 'number' ? info.size : 0;
      }
    }
  } catch {}

  return { fullCount, thumbCount, totalBytes };
}

/**
 * Remove fotos `.jpg` em `katalogo_media/full/` e `thumbs/` cujo hash SHA-256 não está mais referenciado.
 */
export async function cleanupOrphanedMediaFiles(
  referencedSha256: Iterable<string>
): Promise<CleanupOrphanedMediaResult> {
  const keepSet = new Set<string>();
  for (const sha of referencedSha256) {
    if (sha) keepSet.add(sha);
  }

  if (Platform.OS === 'web') {
    let removedFiles = 0;
    let freedBytes = 0;
    for (const [sha, entry] of Array.from(webMemoryMediaCache.entries())) {
      if (keepSet.has(sha)) continue;
      const fullPayload = entry.fullDataUri.split(',')[1] || '';
      const thumbPayload = entry.thumbDataUri.split(',')[1] || '';
      freedBytes += Math.round(((fullPayload.length + thumbPayload.length) * 3) / 4);
      webMemoryMediaCache.delete(sha);
      removedFiles++;
    }
    return { removedFiles, freedBytes };
  }

  const { fullDir, thumbDir } = await ensureNativeDirectories();
  let removedFiles = 0;
  let freedBytes = 0;

  try {
    const fullFiles = await FileSystem.readDirectoryAsync(fullDir);
    for (const name of fullFiles) {
      const sha = name.replace(/\.jpg$/i, '');
      if (!sha || keepSet.has(sha)) continue;
      const uri = `${fullDir}${name}`;
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && !info.isDirectory) {
        freedBytes += typeof info.size === 'number' ? info.size : 0;
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
        removedFiles++;
      }
    }
  } catch {}

  try {
    const thumbFiles = await FileSystem.readDirectoryAsync(thumbDir);
    for (const name of thumbFiles) {
      const sha = name.replace(/_thumb\.jpg$/i, '').replace(/\.jpg$/i, '');
      if (!sha || keepSet.has(sha)) continue;
      const uri = `${thumbDir}${name}`;
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && !info.isDirectory) {
        freedBytes += typeof info.size === 'number' ? info.size : 0;
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
        removedFiles++;
      }
    }
  } catch {}

  return { removedFiles, freedBytes };
}
