import { CatalogItem, CollectionTemplate, ItemStatus } from '../types/collection';

const STATUS_CSV_LABELS: Record<ItemStatus, string> = {
  in_collection: 'Na Coleção',
  wishlist: 'Procurando (Wishlist)',
  duplicate_trade: 'Repetida p/ Troca',
};

function escapeCsvCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  const str = Array.isArray(value) ? value.join('; ') : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exporta a coleção ativa em formato CSV (UTF-8 com BOM, compatível com Excel e Google Sheets).
 */
export function buildCollectionCsv(
  items: CatalogItem[],
  template: CollectionTemplate,
  collectionName: string
): string {
  const headers = [
    'Coleção',
    'Título',
    'Status',
    ...template.fields.map((f) => f.label),
    'Código de Barras',
    'Preço Pago (R$)',
    'Local da Compra',
    'Nota Pessoal',
    'Condição',
    'Observações',
    'Tags',
    'Fotos',
    'Atualizado em',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const item of items) {
    const rowValues: unknown[] = [
      collectionName,
      item.displayTitle,
      STATUS_CSV_LABELS[item.status] || item.status,
      ...template.fields.map((f) => item.customFields[f.key]),
      item.codigoBarras || '',
      item.acquisition?.precoPago !== undefined ? item.acquisition.precoPago.toFixed(2) : '',
      item.acquisition?.localCompra || '',
      item.acquisition?.notaPessoal !== undefined ? item.acquisition.notaPessoal : '',
      item.acquisition?.condicaoItem || '',
      item.acquisition?.observacoes || '',
      item.tags || [],
      item.media?.length || 0,
      item.updatedAt || '',
    ];
    rows.push(rowValues.map(escapeCsvCell).join(','));
  }

  // BOM UTF-8 garante acentuação correta ao abrir direto no Microsoft Excel
  return `\uFEFF${rows.join('\r\n')}`;
}
