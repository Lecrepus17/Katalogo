import {
  CustomFieldValue,
  DuplicateDetectionResult,
  ItemMediaAsset,
  ItemStatus,
} from './collection';

export type AiProviderId = 'gemini' | 'openrouter' | 'groq' | 'ollama' | 'offline';

export interface AiProviderConfig {
  provider: AiProviderId;
  apiKey?: string;
  model?: string;
  ollamaBaseUrl?: string;
  /** Usa o Proxy Seguro no Supabase (vision-catalog-proxy) quando não houver chave pessoal digitada */
  useSupabaseProxy?: boolean;
  /** URL completa da Edge Function (ou derivada automaticamente da URL do Supabase) */
  supabaseProxyUrl?: string;
  /** Anon Key pública do projeto Supabase (nunca service_role) usada no header apikey do proxy */
  supabaseAnonKey?: string;
  /** Fallback automático para heurística local offline caso todos os provedores online falhem */
  offlineFallback?: boolean;
  enableOpenFoodFactsFallback: boolean;
  /** Intervalo mínimo entre requisições no processamento em lote (ms) para evitar 429 */
  batchDelayMs: number;
  /** Máximo de tentativas automáticas em erro transitório / rate limit */
  batchMaxRetries: number;
}

export const DEFAULT_AI_PROVIDER_MODELS: Record<AiProviderId, string> = {
  gemini: 'gemini-flash-lite-latest',
  openrouter: 'google/gemma-4-31b-it:free',
  groq: 'meta-llama/llama-4-scout-17b-16e-instruct',
  ollama: 'llama3.2-vision',
  offline: 'local-heuristic-v1',
};

export const AI_PROVIDER_FALLBACK_MODELS: Record<
  Exclude<AiProviderId, 'ollama' | 'offline'>,
  string[]
> = {
  gemini: ['gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-flash-latest'],
  groq: [
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'meta-llama/llama-4-maverick-17b-128e-instruct',
  ],
  openrouter: [
    'google/gemma-4-31b-it:free',
    'google/gemma-4-26b-a4b-it:free',
    'nvidia/nemotron-3.5-super-vl:free',
    'openrouter/free',
  ],
};

export interface VisionExtractionResult {
  customFields: Record<string, CustomFieldValue>;
  codigoBarras?: string;
  tags: string[];
  confiancaIa: number;
  providerUsed: AiProviderId;
  modelUsed?: string;
  fallbackUsed?: boolean;
  usedSupabaseProxy?: boolean;
  rawJsonText?: string;
  notes?: string;
}

export interface BarcodeLookupResult {
  foundLocally: boolean;
  foundOnline: boolean;
  barcode: string;
  duplicateReport: DuplicateDetectionResult;
  suggestedFields?: Record<string, CustomFieldValue>;
  sourceLabel?: string;
}

export type BatchQueueItemStatus =
  | 'queued'
  | 'hashing'
  | 'analyzing'
  | 'ready_for_review'
  | 'duplicate_detected'
  | 'approved'
  | 'skipped'
  | 'error';

export interface BatchQueueItem {
  queueId: string;
  sourceUri: string;
  sourceWidth?: number;
  sourceHeight?: number;
  fileName?: string;
  status: BatchQueueItemStatus;
  mediaAsset?: ItemMediaAsset;
  visionBase64?: string;
  extracted?: VisionExtractionResult;
  draftFields: Record<string, CustomFieldValue>;
  draftBarcode?: string;
  draftTags: string[];
  draftStatus: ItemStatus;
  duplicateReport?: DuplicateDetectionResult;
  errorMessage?: string;
  attempts: number;
  approved: boolean;
}

export interface BatchQueueProgress {
  total: number;
  completed: number;
  readyForReview: number;
  approved: number;
  duplicatesFlagged: number;
  errors: number;
  isRunning: boolean;
  isPaused: boolean;
}
