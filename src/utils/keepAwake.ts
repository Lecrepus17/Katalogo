import { useEffect } from 'react';
import { Platform } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

/**
 * Mantém a tela do dispositivo acordada enquanto uma operação longa está ativa
 * (ex.: importação em lote ou exportação/sincronização de backup pesado).
 */
export function useKeepScreenAwake(active: boolean, tag = 'katalogo-busy'): void {
  useEffect(() => {
    if (Platform.OS === 'web' || !active) return;

    let mounted = true;
    activateKeepAwakeAsync(tag).catch(() => {});

    return () => {
      if (mounted) {
        mounted = false;
        try {
          const res = deactivateKeepAwake(tag);
          if (res && typeof (res as Promise<void>).catch === 'function') {
            (res as Promise<void>).catch(() => {});
          }
        } catch {}
      }
    };
  }, [active, tag]);
}
