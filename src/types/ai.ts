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
  enableOpenFoodFactsFallback: boolean;
  /** Intervalo mínimo entre requisições no processamento em lote (ms) para evitar 429 */
  batchDelayMs: number;
  /** Máximo de tentativas automáticas em erro transitório / rate limit */
  batchMaxRetries: number;
}

export const DEFAULT_AI_PROVIDER_MODELS: Record<AiProviderId, string> = {
  gemini: 'gemini-2.5-flash',
  openrouter: 'google/gemini-2.5-flash',
  groq: 'meta-llama/llama-4-scout-17b-16e-instruct',
  ollama: 'llava:latest',
  offline: 'local-heuristic-v1',
};

export interface VisionExtractionResult {
  customFields: Record<string, CustomFieldValue>;
  codigoBarras?: string;
  tags: string[];
  confiancaIa: number;
  providerUsed: AiProviderId;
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
