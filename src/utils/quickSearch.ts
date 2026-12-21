import { CatalogItem, Collection, ItemStatus } from '../types/collection';
import { stripAccentsAndNormalize } from './normalization';

export interface QuickSearchResultItem {
  id: string;
  kind: 'collection' | 'item';
  title: string;
  subtitle: string;
  collectionId: string;
  itemId?: string;
  status?: ItemStatus;
  score: number;
}

const STATUS_SHORT: Record<ItemStatus, string> = {
  in_collection: 'Na coleção',
  wishlist: 'Wishlist',
  duplicate_trade: 'Repetida/Troca',
};

/**
 * Busca instantânea global sem acentos em todas as coleções e todos os itens do Katalogo.
 */
export function searchGlobalQuickItems(params: {
  query: string;
  collections: Collection[];
  items: CatalogItem[];
  limit?: number;
}): QuickSearchResultItem[] {
  const { query, collections, items, limit = 25 } = params;
  const normQuery = stripAccentsAndNormalize(query);
  const words = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];
  const colNameById = new Map<string, string>();
  for (const col of collections) {
    colNameById.set(col.id, col.name);
  }

  if (words.length === 0) {
    const colEntries: QuickSearchResultItem[] = collections.slice(0, 6).map((col) => ({
      id: `col:${col.id}`,
      kind: 'collection',
      title: col.name,
      subtitle: 'Trocar para esta coleção',
      collectionId: col.id,
      score: 100,
    }));
    const recentItems: QuickSearchResultItem[] = [...items]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, Math.max(0, limit - colEntries.length))
      .map((item) => ({
        id: `item:${item.id}`,
        kind: 'item',
        title: item.displayTitle,
        subtitle: `${colNameById.get(item.collectionId) || 'Coleção'} • ${STATUS_SHORT[item.status]}`,
        collectionId: item.collectionId,
        itemId: item.id,
        status: item.status,
        score: 50,
      }));
    return [...colEntries, ...recentItems];
  }

  const results: QuickSearchResultItem[] = [];

  for (const col of collections) {
    const normTitle = stripAccentsAndNormalize(`${col.name} ${col.description || ''}`);
    if (!words.every((w) => normTitle.includes(w))) continue;
    const score =
      normTitle === normQuery ? 120 : normTitle.startsWith(normQuery) ? 105 : 85;
    results.push({
      id: `col:${col.id}`,
      kind: 'collection',
      title: col.name,
      subtitle: 'Coleção',
      collectionId: col.id,
      score,
    });
  }

  for (const item of items) {
    const colName = colNameById.get(item.collectionId) || 'Coleção';
    const normTitle = stripAccentsAndNormalize(item.displayTitle);
    const normBarcode = stripAccentsAndNormalize(item.codigoBarras || '');
    const joinedTokens = `${item.searchTokens.join(' ')} ${normTitle} ${normBarcode} ${stripAccentsAndNormalize(colName)}`;
    if (!words.every((w) => joinedTokens.includes(w))) continue;

    let score = 60;
    if (normBarcode && normBarcode === normQuery) score = 150;
    else if (normTitle === normQuery) score = 140;
    else if (normTitle.startsWith(normQuery)) score = 110;
    else if (normTitle.includes(normQuery)) score = 90;

    results.push({
      id: `item:${item.id}`,
      kind: 'item',
      title: item.displayTitle,
      subtitle: `${colName} • ${STATUS_SHORT[item.status]}`,
      collectionId: item.collectionId,
      itemId: item.id,
      status: item.status,
      score,
    });
  }

  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'pt-BR'))
    .slice(0, limit);
}
