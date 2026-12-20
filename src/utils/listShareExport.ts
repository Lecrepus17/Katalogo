import { Platform, Share } from 'react-native';
import { CatalogItem, CollectionTemplate, ItemStatus } from '../types/collection';
import { downloadTextFileOnWeb } from './desktopPwa';

export interface ShareListOptions {
  collectionName: string;
  items: CatalogItem[];
  template: CollectionTemplate;
  filterStatus?: ItemStatus | 'all';
}

/**
 * Gera uma lista de texto formatada pronta para compartilhar no WhatsApp ou grupos de colecionadores.
 */
export function buildShareableItemListText(options: ShareListOptions): string {
  const { collectionName, items, filterStatus = 'all' } = options;
  const filtered =
    filterStatus === 'all' ? items : items.filter((item) => item.status === filterStatus);

  const heading =
    filterStatus === 'wishlist'
      ? `🎯 Wishlist — ${collectionName}`
      : filterStatus === 'duplicate_trade'
      ? `🔄 Repetidas p/ Troca — ${collectionName}`
      : `📦 Coleção — ${collectionName}`;

  if (filtered.length === 0) {
    return `${heading}\n\nNenhum item nesta lista no momento.`;
  }

  const lines = filtered
    .slice()
    .sort((a, b) => a.displayTitle.localeCompare(b.displayTitle, 'pt-BR'))
    .map((item, idx) => {
      const vol = item.customFields.volumeMl ? ` • ${String(item.customFields.volumeMl)} mL` : '';
      const edition = item.customFields.edicaoOuAno
        ? ` (${String(item.customFields.edicaoOuAno)})`
        : '';
      const barcode = item.codigoBarras ? ` [EAN: ${item.codigoBarras}]` : '';
      return `${idx + 1}. ${item.displayTitle}${edition}${vol}${barcode}`;
    });

  return `${heading} (${filtered.length} ${filtered.length === 1 ? 'item' : 'itens'})\n\n${lines.join(
    '\n'
  )}\n\nGerado pelo Katalogo`;
}

/**
 * Compartilha a lista de texto usando o Share nativo no Android/iOS ou Clipboard/Download na Web.
 */
export async function shareFormattedTextList(
  title: string,
  text: string
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return {
          ok: true,
          message: 'Lista copiada para a área de transferência! Cole no WhatsApp ou onde preferir.',
        };
      } catch {}
    }
    const slug = title.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'katalogo_lista';
    const ok = downloadTextFileOnWeb(`${slug}.txt`, text, 'text/plain;charset=utf-8');
    return {
      ok,
      message: ok
        ? 'Arquivo .txt da lista baixado no computador.'
        : 'Não foi possível compartilhar a lista neste navegador.',
    };
  }

  try {
    await Share.share({
      title,
      message: text,
    });
    return { ok: true, message: 'Lista compartilhada!' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Não foi possível compartilhar a lista.',
    };
  }
}
