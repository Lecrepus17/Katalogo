import { AppState, Platform } from 'react-native';

export type CloudSyncStatus = 'idle' | 'checking' | 'syncing' | 'success' | 'error';

export interface CloudSyncSnapshot {
  status: CloudSyncStatus;
  lastSyncAt: string | null;
  lastSyncMessage: string | null;
}

export type CloudSyncListener = (snapshot: CloudSyncSnapshot) => void;

const DEFAULT_DEBOUNCE_MS = 4500;
const LIFECYCLE_THROTTLE_MS = 60_000;

/**
 * Gerenciador reativo de ciclo de vida de sincronização na nuvem (padrão OrdoCompanion).
 * Controla estado ao vivo, debounce pós-mutação, prevenção de concorrência e gatilhos de
 * retorno ao primeiro plano (AppState no mobile, online/visibilitychange na Web).
 */
export class CloudSyncManager {
  private status: CloudSyncStatus = 'idle';
  private lastSyncAt: string | null = null;
  private lastSyncMessage: string | null = null;
  private listeners = new Set<CloudSyncListener>();
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private isSyncInProgress = false;
  private lastLifecycleTriggerAt = 0;

  public getSnapshot(): CloudSyncSnapshot {
    return {
      status: this.status,
      lastSyncAt: this.lastSyncAt,
      lastSyncMessage: this.lastSyncMessage,
    };
  }

  public isBusy(): boolean {
    return this.isSyncInProgress;
  }

  public subscribe(listener: CloudSyncListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<CloudSyncSnapshot>): void {
    if (patch.status !== undefined) this.status = patch.status;
    if (patch.lastSyncAt !== undefined) this.lastSyncAt = patch.lastSyncAt;
    if (patch.lastSyncMessage !== undefined) this.lastSyncMessage = patch.lastSyncMessage;

    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {}
    }
  }

  public setChecking(message = 'Verificando sessão na nuvem...'): void {
    this.emit({ status: 'checking', lastSyncMessage: message });
  }

  public async runExclusive(
    task: () => Promise<{ ok: boolean; message: string }>
  ): Promise<{ ok: boolean; message: string; skipped?: boolean }> {
    if (this.isSyncInProgress) {
      return {
        ok: true,
        skipped: true,
        message: 'Sincronização já está em andamento.',
      };
    }

    this.cancelPendingSync();
    this.isSyncInProgress = true;
    this.emit({ status: 'syncing', lastSyncMessage: 'Sincronizando com a nuvem...' });

    try {
      const result = await task();
      if (result.ok) {
        this.emit({
          status: 'success',
          lastSyncAt: new Date().toISOString(),
          lastSyncMessage: result.message,
        });
      } else {
        this.emit({
          status: 'error',
          lastSyncMessage: result.message,
        });
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado durante a sincronização.';
      this.emit({
        status: 'error',
        lastSyncMessage: msg,
      });
      return { ok: false, message: msg };
    } finally {
      this.isSyncInProgress = false;
    }
  }

  public scheduleDebouncedSync(
    task: () => Promise<{ ok: boolean; message: string }>,
    delayMs = DEFAULT_DEBOUNCE_MS
  ): void {
    this.cancelPendingSync();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.runExclusive(task);
    }, delayMs);
    (this.debounceTimer as unknown as { unref?: () => void })?.unref?.();
  }

  public cancelPendingSync(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  public markIdle(message: string | null = null): void {
    this.emit({ status: 'idle', lastSyncMessage: message });
  }

  public attachLifecycleListeners(
    onResumeOrOnline: () => void,
    throttleMs = LIFECYCLE_THROTTLE_MS
  ): () => void {
    const trigger = () => {
      const now = Date.now();
      if (now - this.lastLifecycleTriggerAt < throttleMs) return;
      this.lastLifecycleTriggerAt = now;
      onResumeOrOnline();
    };

    if (Platform.OS !== 'web') {
      if (AppState && typeof AppState.addEventListener === 'function') {
        const sub = AppState.addEventListener('change', (nextState) => {
          if (nextState === 'active') {
            trigger();
          }
        });
        return () => {
          sub?.remove?.();
        };
      }
      return () => {};
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
      const onVisibility = () => {
        if (document.visibilityState === 'visible') {
          trigger();
        }
      };
      try {
        window.addEventListener('online', trigger);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
          window.removeEventListener('online', trigger);
          document.removeEventListener('visibilitychange', onVisibility);
        };
      } catch {
        return () => {};
      }
    }

    return () => {};
  }

  public resetForTest(): void {
    this.cancelPendingSync();
    this.isSyncInProgress = false;
    this.lastLifecycleTriggerAt = 0;
    this.status = 'idle';
    this.lastSyncAt = null;
    this.lastSyncMessage = null;
  }
}
