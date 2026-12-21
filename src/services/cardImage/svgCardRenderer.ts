import { CatalogItem, Collection, CollectionTemplate, ItemStatus } from '../../types/collection';
import { escapeHtml } from '../../utils/catalogPdfPrinter';

export type CardAspectRatio = '1:1' | '4:5' | '9:16';
export type CardStylePreset = 'current' | 'dark' | 'light' | 'vibrant';

export interface SvgCardPalette {
  background: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
}

const STATUS_LABEL: Record<ItemStatus, string> = {
  in_collection: 'NA COLEÇÃO',
  wishlist: 'WISHLIST',
  duplicate_trade: 'TROCA / REPETIDA',
};

export function resolveCardDimensions(ratio: CardAspectRatio): { width: number; height: number } {
  switch (ratio) {
    case '1:1':
      return { width: 1080, height: 1080 };
    case '9:16':
      return { width: 1080, height: 1920 };
    case '4:5':
    default:
      return { width: 1080, height: 1350 };
  }
}

export function resolveCardPalette(
  preset: CardStylePreset,
  fallback: SvgCardPalette
): SvgCardPalette {
  switch (preset) {
    case 'dark':
      return {
        background: '#0B0F17',
        surface: '#111827',
        border: '#10B981',
        text: '#F8FAFC',
        muted: '#94A3B8',
        accent: '#10B981',
      };
    case 'light':
      return {
        background: '#F8FAFC',
        surface: '#FFFFFF',
        border: '#0F172A',
        text: '#0F172A',
        muted: '#475569',
        accent: '#047857',
      };
    case 'vibrant':
      return {
        background: '#160B2B',
        surface: '#241242',
        border: '#F59E0B',
        text: '#FDF4FF',
        muted: '#C4B5FD',
        accent: '#F59E0B',
      };
    case 'current':
    default:
      return fallback;
  }
}

/**
 * Renderiza um card vetorial SVG sanitizado em alta resolução (1080px),
 * servindo como exportação nítida ou fallback seguro no PC/Web.
 */
export function renderItemCardSvg(params: {
  item: CatalogItem;
  collection: Collection;
  template: CollectionTemplate;
  aspectRatio: CardAspectRatio;
  stylePreset: CardStylePreset;
  palette: SvgCardPalette;
  hidePrivateFields?: boolean;
  photoDataUri?: string;
}): string {
  const {
    item,
    collection,
    template,
    aspectRatio,
    stylePreset,
    palette: basePalette,
    hidePrivateFields = true,
    photoDataUri,
  } = params;

  const { width, height } = resolveCardDimensions(aspectRatio);
  const p = resolveCardPalette(stylePreset, basePalette);
  const photoHeight = aspectRatio === '1:1' ? 500 : aspectRatio === '9:16' ? 980 : 680;
  const titleY = 170 + photoHeight + 64;

  const pills = template.fields
    .slice(0, 6)
    .map((field) => {
      const val = item.customFields[field.key];
      if (val === undefined || val === null || val === '') return null;
      const str = Array.isArray(val) ? val.join(', ') : String(val);
      return `${field.label}: ${str}${field.unit ? ` ${field.unit}` : ''}`;
    })
    .filter((v): v is string => Boolean(v));

  if (!hidePrivateFields && typeof item.acquisition?.precoPago === 'number') {
    pills.push(`Valor: R$ ${item.acquisition.precoPago.toFixed(2).replace('.', ',')}`);
  }

  const pillsSvg = pills
    .slice(0, 6)
    .map((text, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 64 + col * 484;
      const y = titleY + 42 + row * 72;
      return `<rect x="${x}" y="${y}" width="468" height="56" rx="14" fill="${escapeHtml(
        p.surface
      )}" stroke="${escapeHtml(p.border)}" stroke-opacity="0.35" stroke-width="2" />
      <text x="${x + 22}" y="${y + 36}" fill="${escapeHtml(
        p.text
      )}" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="600">${escapeHtml(
        text.slice(0, 32)
      )}</text>`;
    })
    .join('\n');

  const safePhoto =
    photoDataUri && photoDataUri.startsWith('data:image/')
      ? `<image href="${escapeHtml(photoDataUri)}" x="80" y="156" width="920" height="${
          photoHeight - 24
        }" preserveAspectRatio="xMidYMid meet" />`
      : `<text x="540" y="${156 + photoHeight / 2}" text-anchor="middle" fill="${escapeHtml(
          p.muted
        )}" font-family="system-ui, sans-serif" font-size="38" font-weight="700">KATALOGO</text>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${escapeHtml(p.background)}" />
  <rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="36" fill="${escapeHtml(
    p.background
  )}" stroke="${escapeHtml(p.accent)}" stroke-width="6" />
  <text x="64" y="96" fill="${escapeHtml(
    p.accent
  )}" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="800">KATALOGO • ${escapeHtml(
    collection.name.toUpperCase().slice(0, 26)
  )}</text>
  <rect x="740" y="58" width="276" height="52" rx="26" fill="${escapeHtml(p.surface)}" />
  <text x="878" y="93" text-anchor="middle" fill="${escapeHtml(
    p.text
  )}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="800">${escapeHtml(
    STATUS_LABEL[item.status]
  )}</text>
  <rect x="64" y="140" width="952" height="${photoHeight}" rx="28" fill="${escapeHtml(
    p.surface
  )}" />
  ${safePhoto}
  <text x="64" y="${titleY}" fill="${escapeHtml(
    p.text
  )}" font-family="system-ui, -apple-system, sans-serif" font-size="48" font-weight="800">${escapeHtml(
    item.displayTitle.slice(0, 34)
  )}</text>
  ${pillsSvg}
  <text x="540" y="${height - 62}" text-anchor="middle" fill="${escapeHtml(
    p.muted
  )}" font-family="system-ui, sans-serif" font-size="22" font-weight="600">Catalogado com Katalogo</text>
</svg>`;
}
