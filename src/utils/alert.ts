import { Alert, Platform } from 'react-native';

export interface AppAlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

/**
 * Exibe alertas de forma segura no Android/iOS (Alert.alert nativo) e na Web.
 */
export function showAppAlert(
  title: string,
  message?: string,
  buttons?: AppAlertButton[]
): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const confirmButtons = (buttons || []).filter((b) => b.style !== 'cancel');
    if (confirmButtons.length > 0 && typeof window.confirm === 'function') {
      const ok = window.confirm(message ? `${title}\n\n${message}` : title);
      if (ok) {
        confirmButtons[0].onPress?.();
      } else {
        const cancelBtn = (buttons || []).find((b) => b.style === 'cancel');
        cancelBtn?.onPress?.();
      }
      return;
    }
    if (typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
      buttons?.[0]?.onPress?.();
      return;
    }
  }

  Alert.alert(title, message, buttons);
}
