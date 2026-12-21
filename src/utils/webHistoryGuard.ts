import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Helper puro para decidir se um evento `popstate` na Web deve fechar a sub-tela ativa
 * sem fechar indevidamente ao encerrar modais filhos.
 */
export function shouldCloseScreenOnPopState(
  state: unknown,
  expectedScreen: string,
  hasOpenModal: boolean
): boolean {
  if (hasOpenModal) return false;
  const screen =
    state && typeof state === 'object' && 'screen' in state
      ? (state as { screen?: unknown }).screen
      : undefined;
  if (screen === expectedScreen) return false;
  return true;
}

/**
 * Empurra um estado leve no histórico do navegador quando um modal abre na Web,
 * permitindo que o botão Voltar feche apenas o modal em vez de sair da tela atual.
 */
export function useWebModalHistoryGuard(
  visible: boolean,
  onClose: () => void,
  modalKey: string
): void {
  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      !window.history ||
      !visible
    ) {
      return;
    }

    let closedByPop = false;
    try {
      window.history.pushState({ katalogoModal: modalKey }, '');
    } catch {
      return;
    }

    const onPopState = () => {
      closedByPop = true;
      onClose();
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (!closedByPop) {
        try {
          if (window.history.state?.katalogoModal === modalKey) {
            window.history.back();
          }
        } catch {}
      }
    };
  }, [visible, onClose, modalKey]);
}
