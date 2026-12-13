import {
  CatalogItem,
  CollectionTemplate,
  CustomFieldValue,
} from '../types/collection';

/**
 * Remove acentos (NFD), converte para minúsculas e colapsa espaços/pontuação supérflua.
 */
export function stripAccentsAndNormalize(value?: string | number | null): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s:.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BRAND_ALIAS_MAP: Record<string, string> = {
  monster: 'Monster Energy',
  'monster energy': 'Monster Energy',
  'monster energy drink': 'Monster Energy',
  coca: 'Coca-Cola',
  'coca cola': 'Coca-Cola',
  'coca-cola': 'Coca-Cola',
  coke: 'Coca-Cola',
  'red bull': 'Red Bull',
  redbull: 'Red Bull',
  guarana: 'Guaraná Antarctica',
  'guarana antarctica': 'Guaraná Antarctica',
  pepsi: 'Pepsi',
  'pepsi cola': 'Pepsi',
  fanta: 'Fanta',
  sprite: 'Sprite',
  heineken: 'Heineken',
  reign: 'Reign',
  'reign total body fuel': 'Reign',
  rockstar: 'Rockstar Energy',
  'rockstar energy': 'Rockstar Energy',
  arizona: 'AriZona',
  schweppes: 'Schweppes',
  budweiser: 'Budweiser',
  corona: 'Corona',
  'stella artois': 'Stella Artois',
  'hell energy': 'Hell Energy',
  hell: 'Hell Energy',
  baly: 'Baly',
  'baly energy': 'Baly',
  tnt: 'TNT Energy Drink',
  'tnt energy': 'TNT Energy Drink',
  'tnt energy drink': 'TNT Energy Drink',
  'red dragon': 'Red Dragon',
  celsius: 'Celsius',
  ghost: 'Ghost Energy',
  'ghost energy': 'Ghost Energy',
  prime: 'Prime',
  'prime hydration': 'Prime',
  'dr pepper': 'Dr Pepper',
  mountain: 'Mountain Dew',
  'mountain dew': 'Mountain Dew',
  mtn: 'Mountain Dew',
  'mtn dew': 'Mountain Dew',
};

const LOWERCASE_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'com', 'para', 'zero']);

export function toCleanTitleCase(raw: string): string {
  const words = raw.trim().replace(/\s+/g, ' ').split(' ');
  return words
    .map((word, index) => {
      if (!word) return '';
      const cleanLower = word.toLowerCase();
      if (index > 0 && LOWERCASE_WORDS.has(cleanLower)) {
        return cleanLower;
      }
      // Preserva siglas curtas totalmente maiúsculas (ex: TNT, IPA, EUA, HQ)
      if (word.length <= 4 && word === word.toUpperCase() && /^[A-Z0-9]+$/.test(word)) {
        return word;
      }
      return cleanLower.charAt(0).toUpperCase() + cleanLower.slice(1);
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * Normaliza o nome de marca de bebidas para evitar fragmentação no catálogo.
 */
export function normalizeBrandName(rawBrand?: string | null): string {
  if (!rawBrand || typeof rawBrand !== 'string') return '';
  const collapsed = rawBrand.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  const key = stripAccentsAndNormalize(collapsed).replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  if (BRAND_ALIAS_MAP[key]) {
    return BRAND_ALIAS_MAP[key];
  }
  return toCleanTitleCase(collapsed);
}

/**
 * Converte valores textuais ou numéricos de volume para número inteiro em mililitros (mL).
 * Suporta: "473 ml", "473ml", "0,473 L", "0.5L", "16 fl oz", "12 oz", 350.
 */
export function normalizeVolumeMl(rawVolume?: string | number | null): number | undefined {
  if (rawVolume === null || rawVolume === undefined || rawVolume === '') {
    return undefined;
  }
  if (typeof rawVolume === 'number') {
    if (!Number.isFinite(rawVolume) || rawVolume <= 0) return undefined;
    return rawVolume < 10 ? Math.round(rawVolume * 1000) : Math.round(rawVolume);
  }

  const normalized = String(rawVolume).trim().toLowerCase().replace(',', '.');
  if (!normalized) return undefined;

  const numMatch = normalized.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return undefined;
  const numeric = parseFloat(numMatch[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) return undefined;

  if (normalized.includes('oz')) {
    return Math.round(numeric * 29.5735);
  }
  if (/\d\s*l(?:itro|iters|s)?\b/.test(normalized) && !normalized.includes('ml')) {
    return Math.round(numeric * 1000);
  }
  return Math.round(numeric);
}

/**
 * Higieniza códigos de barras EAN/UPC mantendo apenas caracteres alfanuméricos válidos.
 */
export function normalizeBarcode(rawBarcode?: string | null): string | undefined {
  if (!rawBarcode || typeof rawBarcode !== 'string') return undefined;
  const cleaned = rawBarcode.replace(/[^0-9A-Za-z]/g, '').trim();
  return cleaned.length >= 6 ? cleaned : undefined;
}

/**
 * Normaliza o dicionário de customFields de acordo com os tipos do template.
 */
export function normalizeCustomFieldsForTemplate(
  rawFields: Record<string, unknown>,
  template: CollectionTemplate
): Record<string, CustomFieldValue> {
  const normalized: Record<string, CustomFieldValue> = {};

  for (const field of template.fields) {
    const rawValue = rawFields[field.key];
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      continue;
    }

    if (field.key === 'marca' && typeof rawValue === 'string') {
      const cleanBrand = normalizeBrandName(rawValue);
      if (cleanBrand) normalized[field.key] = cleanBrand;
      continue;
    }

    if (field.key === 'volumeMl') {
      const ml = normalizeVolumeMl(rawValue as string | number);
      if (ml !== undefined) normalized[field.key] = ml;
      continue;
    }

    if (field.type === 'number' || field.type === 'currency') {
      const parsed =
        typeof rawValue === 'number'
          ? rawValue
          : parseFloat(String(rawValue).replace(',', '.').replace(/[^\d.-]/g, ''));
      if (Number.isFinite(parsed)) {
        normalized[field.key] = parsed;
      }
      continue;
    }

    if (field.type === 'boolean') {
      if (typeof rawValue === 'boolean') {
        normalized[field.key] = rawValue;
      } else {
        const lower = String(rawValue).trim().toLowerCase();
        if (lower === 'true' || lower === 'sim' || lower === '1') {
          normalized[field.key] = true;
        } else if (lower === 'false' || lower === 'nao' || lower === 'não' || lower === '0') {
          normalized[field.key] = false;
        }
      }
      continue;
    }

    if (field.type === 'multiselect') {
      if (Array.isArray(rawValue)) {
        const list = rawValue
          .map((entry) => String(entry).trim())
          .filter(Boolean);
        if (list.length > 0) normalized[field.key] = Array.from(new Set(list));
      } else if (typeof rawValue === 'string') {
        const list = rawValue
          .split(/[,;/]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (list.length > 0) normalized[field.key] = Array.from(new Set(list));
      }
      continue;
    }

    const strVal = String(rawValue).trim().replace(/\s+/g, ' ');
    if (strVal) {
      normalized[field.key] = strVal;
    }
  }

  // Preserva campos extras legados/customizados ainda não listados no template
  for (const [key, value] of Object.entries(rawFields)) {
    if (normalized[key] !== undefined || value === undefined || value === null || value === '') {
      continue;
    }
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      Array.isArray(value)
    ) {
      normalized[key] = value as CustomFieldValue;
    }
  }

  return normalized;
}

/**
 * Monta um título legível conciso com base na configuração de exibição do template.
 */
export function buildItemDisplayTitle(
  customFields: Record<string, CustomFieldValue>,
  template: CollectionTemplate
): string {
  const parts: string[] = [];
  for (const key of template.titleFieldKeys) {
    const val = customFields[key];
    if (val === undefined || val === null || val === '') continue;
    const text = Array.isArray(val) ? val.join(', ') : String(val);
    // Evita repetir a palavra se a linha/sabor já repetir exatamente a marca
    if (
      parts.length > 0 &&
      stripAccentsAndNormalize(parts[parts.length - 1]) === stripAccentsAndNormalize(text)
    ) {
      continue;
    }
    parts.push(text);
  }
  if (parts.length > 0) {
    const volume = customFields.volumeMl;
    const baseTitle = parts.join(' ');
    return typeof volume === 'number' && !baseTitle.includes(`${volume}`)
      ? `${baseTitle} (${volume}mL)`
      : baseTitle;
  }
  return 'Item sem título';
}

/**
 * Extrai tokens normalizados sem acento para pesquisa instantânea 100% offline.
 */
export function buildItemSearchTokens(
  item: Pick<CatalogItem, 'displayTitle' | 'codigoBarras' | 'tags' | 'customFields' | 'acquisition'>,
  _template?: CollectionTemplate
): string[] {
  const rawChunks: string[] = [
    item.displayTitle || '',
    item.codigoBarras || '',
    ...(item.tags || []),
    item.acquisition?.localCompra || '',
    item.acquisition?.observacoes || '',
  ];

  for (const val of Object.values(item.customFields || {})) {
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      rawChunks.push(...val.map((v) => String(v)));
    } else if (typeof val === 'number') {
      rawChunks.push(String(val), `${val}ml`);
    } else {
      rawChunks.push(String(val));
    }
  }

  const tokenSet = new Set<string>();
  for (const chunk of rawChunks) {
    const norm = stripAccentsAndNormalize(chunk);
    if (!norm) continue;
    tokenSet.add(norm);
    for (const part of norm.split(/\s+/)) {
      if (part.length >= 2) {
        tokenSet.add(part);
      }
    }
  }

  return Array.from(tokenSet);
}

/**
 * Tokeniza um texto para cálculo de similaridade Jaccard.
 */
export function tokenizeForSimilarity(value?: CustomFieldValue): Set<string> {
  if (value === undefined || value === null) return new Set();
  const str = Array.isArray(value) ? value.join(' ') : String(value);
  const norm = stripAccentsAndNormalize(str);
  if (!norm) return new Set();
  return new Set(norm.split(/\s+/).filter(Boolean));
}

export function computeJaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
