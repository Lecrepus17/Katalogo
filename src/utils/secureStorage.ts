import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const SECURE_STORAGE_KEYS = {
  AI_API_KEY: 'katalogo_ai_api_key_v1',
  DRIVE_ACCESS_TOKEN: 'katalogo_drive_token_v1',
  DRIVE_REFRESH_TOKEN: 'katalogo_drive_refresh_token_v1',
  DRIVE_BROKER_HANDLE: 'katalogo_drive_broker_handle_v1',
  GOOGLE_CLIENT_SECRET: 'katalogo_google_client_secret_v1',
  SUPABASE_ANON_KEY: 'katalogo_supabase_anon_key_v1',
} as const;

export type WebSecureStorageMode = 'session' | 'memory';

// Cache em RAM usado para modo 'memory' na Web e como fallback seguro sem gravar em disco plaintext
const memorySecureMap = new Map<string, string>();
const trackedKeys = new Set<string>(Object.values(SECURE_STORAGE_KEYS));

/**
 * Sanitiza chaves para cumprir a restrição nativa do expo-secure-store: [A-Za-z0-9._-]+
 */
export function sanitizeSecureKey(rawKey: string): string {
  const sanitized = String(rawKey || '').replace(/[^A-Za-z0-9._-]/g, '_');
  return sanitized.length > 0 ? sanitized : 'katalogo_secure_key';
}

function getWebSessionStorage(): Storage | null {
  if (Platform.OS !== 'web') return null;
  try {
    const g = globalThis as unknown as { sessionStorage?: Storage };
    if (g && g.sessionStorage && typeof g.sessionStorage.getItem === 'function') {
      return g.sessionStorage;
    }
  } catch {
    // sessionStorage indisponível (sandbox/CSP restritiva)
  }
  return null;
}

async function isNativeSecureStoreAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (typeof SecureStore.isAvailableAsync === 'function') {
      return await SecureStore.isAvailableAsync();
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Recupera um segredo do cofre seguro da plataforma:
 * - Android/iOS: Keystore / Keychain via expo-secure-store (fallback apenas em RAM)
 * - Web: sessionStorage ('session') ou apenas RAM ('memory') — nunca grava em localStorage
 */
export async function getSecureItem(
  key: string,
  webMode: WebSecureStorageMode = 'session'
): Promise<string | null> {
  const safeKey = sanitizeSecureKey(key);
  trackedKeys.add(safeKey);

  if (Platform.OS === 'web') {
    if (webMode === 'memory') {
      return memorySecureMap.get(safeKey) ?? null;
    }

    const ss = getWebSessionStorage();
    if (ss) {
      try {
        const val = ss.getItem(safeKey);
        if (val !== null) return val;
      } catch {
        // Fallback abaixo
      }
    }

    return memorySecureMap.get(safeKey) ?? null;
  }

  try {
    if (await isNativeSecureStoreAvailable()) {
      const value = await SecureStore.getItemAsync(safeKey);
      if (value !== null && value !== undefined) {
        return value;
      }
    }
  } catch {
    // Evita crash no Hermes; retorna fallback em RAM se houver
  }

  return memorySecureMap.get(safeKey) ?? null;
}

/**
 * Grava um segredo no cofre seguro da plataforma.
 * Em nenhuma hipótese grava em AsyncStorage ou localStorage plaintext.
 */
export async function setSecureItem(
  key: string,
  value: string,
  webMode: WebSecureStorageMode = 'session'
): Promise<void> {
  const safeKey = sanitizeSecureKey(key);
  trackedKeys.add(safeKey);

  if (!value) {
    await deleteSecureItem(safeKey);
    return;
  }

  if (Platform.OS === 'web') {
    if (webMode === 'memory') {
      memorySecureMap.set(safeKey, value);
      const ss = getWebSessionStorage();
      if (ss) {
        try {
          ss.removeItem(safeKey);
        } catch {}
      }
      return;
    }

    const ss = getWebSessionStorage();
    if (ss) {
      try {
        ss.setItem(safeKey, value);
      } catch {
        memorySecureMap.set(safeKey, value);
      }
    } else {
      memorySecureMap.set(safeKey, value);
    }
    return;
  }

  try {
    if (await isNativeSecureStoreAvailable()) {
      await SecureStore.setItemAsync(safeKey, value);
      return;
    }
  } catch {
    // Fallback estrito para RAM apenas (nunca grava segredo plaintext em AsyncStorage)
  }
  memorySecureMap.set(safeKey, value);
}

/**
 * Remove um segredo do cofre seguro e da memória volátil.
 */
export async function deleteSecureItem(key: string): Promise<void> {
  const safeKey = sanitizeSecureKey(key);
  memorySecureMap.delete(safeKey);

  if (Platform.OS === 'web') {
    const ss = getWebSessionStorage();
    if (ss) {
      try {
        ss.removeItem(safeKey);
      } catch {}
    }
    return;
  }

  try {
    if (await isNativeSecureStoreAvailable()) {
      await SecureStore.deleteItemAsync(safeKey);
    }
  } catch {
    // Ignora se chave não existia ou hardware keystore indisponível
  }
}

/**
 * Remove todos os segredos conhecidos do cofre seguro.
 */
export async function clearAllSecureItems(extraKeys: string[] = []): Promise<void> {
  const allKeys = new Set<string>([...trackedKeys, ...extraKeys.map(sanitizeSecureKey)]);
  await Promise.all(Array.from(allKeys).map((k) => deleteSecureItem(k)));
}

export function resetMemorySecureStorageForTest(): void {
  memorySecureMap.clear();
}
