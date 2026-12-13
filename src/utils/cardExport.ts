import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

/**
 * Captura um card React Native via react-native-view-shot e abre o compartilhamento nativo (expo-sharing).
 * Na Web, informa com segurança caso o navegador não suporte compartilhamento direto do arquivo local.
 */
export async function captureAndShareCollectorCard(
  viewRef: React.RefObject<unknown>,
  itemTitle: string
): Promise<{ ok: boolean; uri?: string; message: string }> {
  try {
    if (!viewRef.current) {
      return {
        ok: false,
        message: 'Card visual ainda não está pronto para captura.',
      };
    }

    const uri = await captureRef(viewRef as any, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
    });

    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        try {
          const anchor = document.createElement('a');
          anchor.href = uri;
          anchor.download = `${itemTitle.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}_katalogo.png`;
          anchor.click();
          return {
            ok: true,
            uri,
            message: 'Card PNG baixado com sucesso!',
          };
        } catch {}
      }
      return {
        ok: true,
        uri,
        message: 'Card gerado com sucesso.',
      };
    }

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return {
        ok: true,
        uri,
        message: 'Compartilhamento nativo indisponível neste dispositivo.',
      };
    }

    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      dialogTitle: `Compartilhar ${itemTitle}`,
    });

    return {
      ok: true,
      uri,
      message: 'Card compartilhado com sucesso!',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao exportar card visual.',
    };
  }
}
