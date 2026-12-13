/**
 * Tipos centrais do domínio Multi-Coleção do Katalogo.
 */

export type FieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'multiselect'
  | 'boolean'
  | 'date'
  | 'currency';

export interface TemplateFieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  unit?: string;
  /** Permite usar este campo como chip de filtro rápido (Modo Mercado / Prateleira) */
  isFacet?: boolean;
  /** Orienta a IA Vision sobre como extrair o campo da foto */
  aiHint?: string;
}

export interface DuplicateFieldWeight {
  fieldKey: string;
  weight: number;
  matchMode: 'exact_normalized' | 'token_similarity' | 'numeric_exact';
}

export type CollectionPresetId =
  | 'preset_beverage_cans'
  | 'preset_diecast'
  | 'preset_coins_banknotes'
  | 'preset_books_manga'
  | 'preset_custom_free';

export interface CollectionTemplate {
  id: string;
  presetId: CollectionPresetId;
  name: string;
  shortLabel: string;
  description: string;
  icon: string;
  accentColor: string;
  /** Ordem dos campos usada para compor o título principal do card */
  titleFieldKeys: string[];
  /** Ordem dos campos usada para compor o subtítulo do card */
  subtitleFieldKeys: string[];
  /** Ordem dos chips facetados rápidos (ex: marca -> sabor -> volumeMl) */
  quickFacetKeys: string[];
  fields: TemplateFieldDefinition[];
  duplicateKeyWeights: DuplicateFieldWeight[];
  aiSystemPromptInstructions: string;
  isNativePreset: boolean;
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  templateId: string;
  icon?: string;
  accentColor?: string;
  createdAt: string;
  updatedAt: string;
}

export type ItemStatus = 'in_collection' | 'wishlist' | 'duplicate_trade';

export type ItemCondition =
  | 'mint_sealed'
  | 'mint_empty'
  | 'good'
  | 'fair'
  | 'damaged';

export interface ItemMediaAsset {
  id: string;
  sha256: string;
  /** URI local otimizada (Filesystem nativo ou chave idb:// no Web PWA) */
  uri: string;
  /** URI da thumbnail leve (<= 320px) para listagens de 170+ itens */
  thumbnailUri: string;
  mimeType: string;
  width?: number;
  height?: number;
  byteSize?: number;
  isPrimary?: boolean;
  driveFileId?: string;
  createdAt: string;
}

export interface AcquisitionMetadata {
  precoPago?: number;
  moeda?: string;
  localCompra?: string;
  dataAquisicao?: string;
  /** Avaliação pessoal de 1 a 5 */
  notaPessoal?: number;
  condicaoItem?: ItemCondition;
  quantidadeRepetidas?: number;
  observacoes?: string;
}

/**
 * Campos tipados do Caso de Uso #1 (Preset Latinhas & Bebidas).
 * Mantidos em customFields do CatalogItem com total compatibilidade de schema dinâmico.
 */
export interface BeverageCanFields {
  marca: string;
  linha?: string;
  sabor: string;
  volumeMl?: number;
  edicaoOuAno?: string;
  paisOrigem?: string;
  coresPredominantes?: string[];
  acabamentoLata?: string;
  anoLancamento?: number;
}

export type CustomFieldValue = string | number | boolean | string[] | null | undefined;

export interface CatalogItem {
  id: string;
  collectionId: string;
  templateId: string;
  /** Título calculado ou customizado para exibição rápida */
  displayTitle: string;
  status: ItemStatus;
  codigoBarras?: string;
  tags: string[];
  /** Confiança da última extração de IA Vision (0.0 a 1.0) */
  confiancaIa?: number;
  aiProviderUsed?: string;
  customFields: Record<string, CustomFieldValue>;
  acquisition?: AcquisitionMetadata;
  media: ItemMediaAsset[];
  /** Tokens pré-normalizados sem acento para busca instantânea 100% offline */
  searchTokens: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FacetOptionCount {
  value: string;
  label: string;
  count: number;
}

export interface FacetFilterState {
  status?: ItemStatus | 'all';
  facets: Record<string, string | undefined>;
}

export interface FacetedQueryResult {
  items: CatalogItem[];
  totalInCollection: number;
  facetOptions: Record<string, FacetOptionCount[]>;
}

export interface CollectionStats {
  collectionId: string;
  totalItems: number;
  inCollectionCount: number;
  wishlistCount: number;
  duplicateTradeCount: number;
  totalEstimatedSpent: number;
  averageRating: number | null;
  topBrands: Array<{ label: string; count: number }>;
  byVolume: Array<{ label: string; count: number }>;
  byCountry: Array<{ label: string; count: number }>;
  byPrimaryFacet: Array<{ label: string; count: number }>;
}

export type DuplicateVerdict =
  | 'exact_owned'
  | 'wishlist_match'
  | 'similar_warning'
  | 'not_found';

export interface DuplicateCandidateMatch {
  item: CatalogItem;
  score: number;
  matchType: 'sha256' | 'barcode' | 'fields';
  reasons: string[];
}

export interface DuplicateDetectionResult {
  verdict: DuplicateVerdict;
  headline: string;
  subheadline: string;
  matches: DuplicateCandidateMatch[];
}
