import { useEffect } from 'react';
import { Platform } from 'react-native';

export interface KeyboardShortcutLike {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  preventDefault?: () => void;
}

/**
 * Detecta Ctrl+K ou Cmd+K (ignorando combinações com Alt).
 */
export function isQuickSearchShortcut(e: KeyboardShortcutLike | null | undefined): boolean {
  if (!e || typeof e.key !== 'string') return false;
  if (e.altKey) return false;
  const hasModifier = Boolean(e.ctrlKey || e.metaKey);
  if (!hasModifier) return false;
  return e.key.toLowerCase() === 'k';
}

export function isEscapeKey(e: KeyboardShortcutLike | null | undefined): boolean {
  return Boolean(e && typeof e.key === 'string' && e.key === 'Escape');
}

type EscapeHandlerEntry = {
  id: number;
  handler: () => void;
};

let nextEscapeId = 1;
const escapeStack: EscapeHandlerEntry[] = [];

/**
 * Registra um fechamento de modal na pilha LIFO para a tecla Esc na Web/PC.
 */
export function registerWebEscapeHandler(handler: () => void): () => void {
  const id = nextEscapeId++;
  escapeStack.push({ id, handler });
  return () => {
    const idx = escapeStack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      escapeStack.splice(idx, 1);
    }
  };
}

export function triggerTopWebEscapeHandler(): boolean {
  const top = escapeStack[escapeStack.length - 1];
  if (!top) return false;
  top.handler();
  return true;
}

export function getRegisteredEscapeHandlerCount(): number {
  return escapeStack.length;
}

export function clearWebEscapeHandlersForTest(): void {
  escapeStack.length = 0;
}

/**
 * Hook seguro multiplataforma: fecha o modal ao pressionar Esc exclusivamente na Web/PC.
 */
export function useWebEscapeClose(visible: boolean, onClose: () => void): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !visible) {
      return;
    }
    return registerWebEscapeHandler(onClose);
  }, [visible, onClose]);
}

/**
 * Anexa listeners globais de teclado no Desktop/Web (Ctrl+K/Cmd+K e Esc).
 * Retorna função noop com segurança fora do ambiente Web (Android APK / Hermes).
 */
export function attachGlobalWebKeyboardListeners(options: {
  onQuickSearch: () => void;
}): () => void {
  if (
    Platform.OS !== 'web' ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return () => {};
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (isQuickSearchShortcut(event)) {
      event.preventDefault?.();
      options.onQuickSearch();
      return;
    }
    if (isEscapeKey(event)) {
      if (triggerTopWebEscapeHandler()) {
        event.preventDefault?.();
      }
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => {
    window.removeEventListener('keydown', handleKeyDown);
  };
}
