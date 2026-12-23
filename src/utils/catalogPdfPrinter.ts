import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { readMediaDataUriForPrint } from '../services/media/ImageStorageService';
import {
  CatalogItem,
  Collection,
  CollectionTemplate,
  ItemMediaAsset,
  ItemStatus,
} from '../types/collection';
import { downloadTextFileOnWeb } from './desktopPwa';

export interface CatalogPdfOptions {
  collection: Collection;
  template: CollectionTemplate;
  items: CatalogItem[];
  filterStatus?: ItemStatus | 'all';
  includePhotos?: boolean;
  includeAcquisitionDetails?: boolean;
  photoDataUriMap?: Record<string, string>;
  generatedAt?: string;
}

const STATUS_BADGE: Record<ItemStatus, string> = {
  in_collection: 'Na Coleção',
  wishlist: 'Wishlist',
  duplicate_trade: 'Repetida / Troca',
};

function isEmbeddableImageUri(uri?: string): uri is string {
  return Boolean(
    uri &&
      (uri.startsWith('data:image/') ||
        uri.startsWith('https://') ||
        uri.startsWith('http://'))
  );
}

export function getPrimaryItemMedia(item: CatalogItem): ItemMediaAsset | undefined {
  return item.media?.find((m) => m.isPrimary) || item.media?.[0];
}

export function getCatalogMediaPhotoKey(asset?: ItemMediaAsset): string {
  if (!asset) return '';
  return asset.sha256 || asset.id || asset.thumbnailUri || asset.uri || '';
}

/**
 * Resolve todas as fotos principais únicas em Data URIs seguras (`data:image/...;base64,...`)
 * ou URLs HTTP(S), sem limite arbitrário de quantidade e com concorrência controlada.
 */
export async function prepareCatalogPdfPhotoMap(
  items: CatalogItem[],
  options?: {
    concurrency?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Record<string, string>> {
  const uniqueAssets = new Map<string, ItemMediaAsset>();
  for (const item of items) {
    const asset = getPrimaryItemMedia(item);
    const key = getCatalogMediaPhotoKey(asset);
    if (!asset || !key || uniqueAssets.has(key)) continue;
    uniqueAssets.set(key, asset);
  }

  const entries = Array.from(uniqueAssets.entries());
  const total = entries.length;
  const result: Record<string, string> = {};
  if (total === 0) return result;

  const concurrency = Math.max(1, options?.concurrency ?? 6);
  let cursor = 0;
  let done = 0;

  const worker = async () => {
    while (cursor < total) {
      const idx = cursor++;
      const [key, asset] = entries[idx];
      try {
        const uri = await readMediaDataUriForPrint(asset);
        if (isEmbeddableImageUri(uri || undefined)) {
          result[key] = uri!;
        }
      } catch {
        // Ignora mídia indisponível para não gerar ícone de imagem quebrada
      } finally {
        done++;
        options?.onProgress?.(done, total);
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(workers);
  return result;
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Gera HTML/CSS A4 sanitizado para o Catálogo Visual ou Checklist imprimível da coleção.
 */
export function buildCatalogPrintHtml(options: CatalogPdfOptions): string {
  const {
    collection,
    template,
    items,
    filterStatus = 'all',
    includePhotos = true,
    includeAcquisitionDetails = false,
    photoDataUriMap = {},
    generatedAt = new Date().toLocaleDateString('pt-BR'),
  } = options;

  const filtered =
    filterStatus === 'all' ? items : items.filter((item) => item.status === filterStatus);
  const sorted = [...filtered].sort((a, b) =>
    a.displayTitle.localeCompare(b.displayTitle, 'pt-BR')
  );
  const isChecklist = filterStatus === 'wishlist';
  const headingSuffix =
    filterStatus === 'wishlist'
      ? 'Checklist Wishlist'
      : filterStatus === 'duplicate_trade'
      ? 'Repetidas para Troca'
      : filterStatus === 'in_collection'
      ? 'Itens na Coleção'
      : 'Catálogo Completo';

  const cardsHtml = sorted
    .map((item) => {
      const primaryAsset = getPrimaryItemMedia(item);
      const photoKey = getCatalogMediaPhotoKey(primaryAsset);
      const rawUri =
        (photoKey && photoDataUriMap[photoKey]) ||
        primaryAsset?.thumbnailUri ||
        primaryAsset?.uri;
      // Bloqueia file:// e idb:// pois o WebView do expo-print no Android exibe ícone quebrado
      const safeUri = includePhotos && isEmbeddableImageUri(rawUri) ? escapeHtml(rawUri) : '';

      const metaRows = template.fields
        .slice(0, 5)
        .map((field) => {
          const val = item.customFields[field.key];
          if (val === undefined || val === null || val === '') return '';
          const txt = Array.isArray(val) ? val.join(', ') : String(val);
          return `<div><strong>${escapeHtml(field.label)}:</strong> ${escapeHtml(txt)}${
            field.unit ? ` ${escapeHtml(field.unit)}` : ''
          }</div>`;
        })
        .filter(Boolean)
        .join('');

      const acqParts: string[] = [];
      if (includeAcquisitionDetails && item.acquisition) {
        if (typeof item.acquisition.precoPago === 'number') {
          acqParts.push(`R$ ${item.acquisition.precoPago.toFixed(2).replace('.', ',')}`);
        }
        if (item.acquisition.localCompra) {
          acqParts.push(escapeHtml(item.acquisition.localCompra));
        }
        if (typeof item.acquisition.notaPessoal === 'number') {
          acqParts.push(`Nota ${item.acquisition.notaPessoal}/5`);
        }
      }

      return `
        <article class="card">
          ${
            isChecklist
              ? '<div class="checkbox">☐</div>'
              : `<div class="badge">${escapeHtml(STATUS_BADGE[item.status])}</div>`
          }
          ${
            safeUri
              ? `<div class="photo-wrap"><img src="${safeUri}" alt="${escapeHtml(item.displayTitle)}" /></div>`
              : ''
          }
          <h3>${escapeHtml(item.displayTitle)}</h3>
          <div class="meta">${metaRows}</div>
          ${item.codigoBarras ? `<div class="barcode">EAN: ${escapeHtml(item.codigoBarras)}</div>` : ''}
          ${acqParts.length > 0 ? `<div class="acq">${acqParts.join(' • ')}</div>` : ''}
        </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(collection.name)} — ${escapeHtml(headingSuffix)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0F172A; margin: 0; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #10B981; padding-bottom: 8px; margin-bottom: 14px; }
    header h1 { margin: 0; font-size: 20px; }
    header p { margin: 2px 0 0; font-size: 12px; color: #475569; }
    .summary { font-size: 12px; color: #334155; text-align: right; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .card { border: 1px solid #CBD5E1; border-radius: 10px; padding: 10px; break-inside: avoid; position: relative; background: #FFFFFF; }
    .badge { display: inline-block; font-size: 9px; font-weight: 700; text-transform: uppercase; background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; border-radius: 999px; padding: 2px 7px; margin-bottom: 6px; }
    .checkbox { font-size: 18px; line-height: 1; margin-bottom: 4px; color: #0F172A; }
    .photo-wrap { width: 100%; height: 120px; display: flex; align-items: center; justify-content: center; background: #F8FAFC; border-radius: 6px; margin-bottom: 6px; overflow: hidden; }
    .photo-wrap img { width: auto; height: auto; display: block; max-width: 100%; max-height: 100%; object-fit: contain; }
    h3 { margin: 0 0 6px; font-size: 12px; line-height: 1.3; }
    .meta { font-size: 10px; color: #334155; line-height: 1.45; }
    .barcode { margin-top: 5px; font-size: 9px; color: #64748B; font-family: monospace; }
    .acq { margin-top: 4px; font-size: 10px; font-weight: 600; color: #047857; }
    .empty { padding: 32px; text-align: center; color: #64748B; border: 1px dashed #CBD5E1; border-radius: 10px; }
    footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #E2E8F0; font-size: 10px; color: #64748B; text-align: center; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(collection.name)}</h1>
      <p>${escapeHtml(headingSuffix)} • Template: ${escapeHtml(template.name)}</p>
    </div>
    <div class="summary">
      <strong>${sorted.length}</strong> ${sorted.length === 1 ? 'item' : 'itens'}<br/>
      Gerado em ${escapeHtml(generatedAt)}
    </div>
  </header>
  ${
    sorted.length > 0
      ? `<section class="grid">${cardsHtml}</section>`
      : `<div class="empty">Nenhum item encontrado para este filtro.</div>`
  }
  <footer>Gerado offline pelo Katalogo</footer>
</body>
</html>`;
}

/**
 * Exporta o catálogo em PDF nativo (Android/iOS via expo-print + expo-sharing)
 * ou abre impressão/download HTML na Web.
 */
export async function exportCatalogPdf(
  options: CatalogPdfOptions
): Promise<{ ok: boolean; uri?: string; message: string }> {
  let effectiveOptions = options;
  if (options.includePhotos !== false && options.photoDataUriMap === undefined) {
    const filterStatus = options.filterStatus ?? 'all';
    const filtered =
      filterStatus === 'all'
        ? options.items
        : options.items.filter((item) => item.status === filterStatus);
    const resolvedMap = await prepareCatalogPdfPhotoMap(filtered);
    effectiveOptions = { ...options, photoDataUriMap: resolvedMap };
  }

  const html = buildCatalogPrintHtml(effectiveOptions);

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      try {
        const win = window.open('', '_blank', 'width=960,height=720');
        if (win && win.document) {
          win.document.open();
          win.document.write(html);
          win.document.close();
          win.focus?.();
          setTimeout(() => {
            try {
              win.print?.();
            } catch {}
          }, 250);
          return {
            ok: true,
            message: 'Janela de impressão aberta! Escolha "Salvar como PDF" para baixar.',
          };
        }
      } catch {}
    }
    const slug = options.collection.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'colecao';
    const ok = downloadTextFileOnWeb(`katalogo_${slug}.html`, html, 'text/html;charset=utf-8');
    return {
      ok,
      message: ok
        ? 'Catálogo HTML salvo! Abra no navegador e pressione Ctrl+P → Salvar como PDF.'
        : 'Não foi possível gerar o PDF neste navegador.',
    };
  }

  try {
    const file = await Print.printToFileAsync({ html });
    if (file?.uri && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Catálogo ${options.collection.name}`,
      });
      return { ok: true, uri: file.uri, message: 'Catálogo PDF gerado e pronto para compartilhar!' };
    }
    await Print.printAsync({ html });
    return { ok: true, uri: file?.uri, message: 'Catálogo enviado para impressão!' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao gerar catálogo PDF.',
    };
  }
}
