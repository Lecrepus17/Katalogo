import { Platform, Share } from 'react-native';

/**
 * Utilitário unificado de área de transferência e compartilhamento de texto.
 * Na Web usa navigator.clipboard (guarda Platform.OS === 'web').
 * No Android/iOS usa Share.share (100% Hermes-safe).
 */
export async function copyToClipboard(text: string, title?: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (Platform.OS === 'web') {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    }

    await Share.share({
      message: text,
      title: title || 'Katalogo',
    });
    return true;
  } catch {
    return false;
  }
}

export async function readFromClipboard(): Promise<string> {
  try {
    if (Platform.OS === 'web') {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.readText === 'function'
      ) {
        return await navigator.clipboard.readText();
      }
    }
  } catch {}
  return '';
}
