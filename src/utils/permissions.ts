import { Linking, Platform } from 'react-native';
import { showAppAlert } from './alert';

export interface PermissionDeniedAlertParams {
  title: string;
  message: string;
  canAskAgain?: boolean;
}

/**
 * Exibe alerta padronizado quando uma permissão nativa (câmera/galeria) é negada.
 * Se o Android/iOS bloqueou novos prompts (`canAskAgain === false`), oferece atalho direto para as Configurações do app.
 */
export function alertPermissionDenied({
  title,
  message,
  canAskAgain,
}: PermissionDeniedAlertParams): void {
  if (Platform.OS !== 'web' && canAskAgain === false) {
    showAppAlert(
      title,
      `${message}\n\nA permissão foi bloqueada no sistema. Abra as Configurações do app para reativá-la.`,
      [
        { text: 'Agora não', style: 'cancel' },
        {
          text: 'Abrir Configurações',
          onPress: () => {
            Linking.openSettings().catch(() => {});
          },
        },
      ]
    );
    return;
  }

  showAppAlert(title, message);
}
