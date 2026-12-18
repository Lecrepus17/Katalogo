import { Platform } from 'react-native';

export interface DeferredBeforeInstallPromptEvent {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

export interface PwaInstallPromptResult {
  outcome: 'accepted' | 'dismissed' | 'already_installed' | 'manual_instructions';
  message: string;
}

const PWA_MANUAL_INSTRUCTIONS =
  'Para instalar no PC: clique no ícone de instalação na barra de endereços do Chrome/Edge (ou menu ⋮ ➔ Instalar Katalogo).';

export function isDesktopWebEnvironment(): boolean {
  return Platform.OS === 'web';
}

export function isRunningAsStandalonePwa(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return false;
  }
  try {
    if (typeof window.matchMedia === 'function') {
      if (
        window.matchMedia('(display-mode: standalone)')?.matches ||
        window.matchMedia('(display-mode: window-controls-overlay)')?.matches
      ) {
        return true;
      }
    }
    if ((window.navigator as { standalone?: boolean })?.standalone === true) {
      return true;
    }
  } catch {}
  return false;
}

export function canTriggerNativePwaInstall(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return false;
  }
  const win = window as unknown as {
    __katalogoDeferredPwaPrompt?: DeferredBeforeInstallPromptEvent | null;
  };
  return Boolean(
    win.__katalogoDeferredPwaPrompt &&
      typeof win.__katalogoDeferredPwaPrompt.prompt === 'function'
  );
}

export async function triggerPwaInstallPrompt(): Promise<PwaInstallPromptResult> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return {
      outcome: 'manual_instructions',
      message: PWA_MANUAL_INSTRUCTIONS,
    };
  }

  if (isRunningAsStandalonePwa()) {
    return {
      outcome: 'already_installed',
      message: 'O Katalogo já está rodando instalado como aplicativo standalone no PC!',
    };
  }

  const win = window as unknown as {
    __katalogoDeferredPwaPrompt?: DeferredBeforeInstallPromptEvent | null;
  };
  const deferred = win.__katalogoDeferredPwaPrompt;

  if (deferred && typeof deferred.prompt === 'function') {
    try {
      await deferred.prompt();
      const choice = deferred.userChoice
        ? await deferred.userChoice
        : { outcome: 'accepted' as const };
      win.__katalogoDeferredPwaPrompt = null;
      if (choice.outcome === 'accepted') {
        return {
          outcome: 'accepted',
          message: 'Katalogo instalado como app no computador!',
        };
      }
      return {
        outcome: 'dismissed',
        message: 'Instalação cancelada. Você pode instalar depois pela barra de endereços.',
      };
    } catch {
      win.__katalogoDeferredPwaPrompt = null;
    }
  }

  return {
    outcome: 'manual_instructions',
    message: PWA_MANUAL_INSTRUCTIONS,
  };
}

/**
 * Baixa um arquivo JSON/texto diretamente no computador (Web) sem vazar APIs DOM para o Hermes Android.
 */
export function downloadTextFileOnWeb(
  filename: string,
  content: string,
  mimeType = 'application/json;charset=utf-8'
): boolean {
  if (
    Platform.OS !== 'web' ||
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      try {
        anchor.parentNode?.removeChild(anchor);
        URL.revokeObjectURL(url);
      } catch {}
    }, 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Baixa um arquivo binário (ex.: backup `.zip`) diretamente no computador (Web) com guarda Hermes-safe.
 */
export function downloadBinaryFileOnWeb(
  filename: string,
  bytes: Uint8Array,
  mimeType = 'application/zip'
): boolean {
  if (
    Platform.OS !== 'web' ||
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  try {
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      try {
        anchor.parentNode?.removeChild(anchor);
        URL.revokeObjectURL(url);
      } catch {}
    }, 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Seleciona múltiplos arquivos de imagem no navegador Desktop via input file (drag-and-drop / seletor do PC).
 */
export function pickMultipleImageFilesOnWeb(): Promise<Array<{ uri: string; fileName: string }>> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return Promise.resolve([]);
  }

  return new Promise((resolve) => {
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.style.display = 'none';

      input.onchange = () => {
        const files = Array.from(input.files || []);
        const results: Array<{ uri: string; fileName: string }> = [];
        let pending = files.length;
        if (pending === 0) {
          input.parentNode?.removeChild(input);
          resolve([]);
          return;
        }

        for (const file of files) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              results.push({ uri: reader.result, fileName: file.name });
            }
            pending--;
            if (pending === 0) {
              input.parentNode?.removeChild(input);
              resolve(results);
            }
          };
          reader.onerror = () => {
            pending--;
            if (pending === 0) {
              input.parentNode?.removeChild(input);
              resolve(results);
            }
          };
          reader.readAsDataURL(file);
        }
      };

      document.body.appendChild(input);
      input.click();
    } catch {
      resolve([]);
    }
  });
}
