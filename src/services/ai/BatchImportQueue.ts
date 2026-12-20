import {
  AiProviderConfig,
  BatchQueueItem,
  BatchQueueProgress,
  VisionExtractionResult,
} from '../../types/ai';
import {
  CatalogItem,
  CollectionTemplate,
  CustomFieldValue,
} from '../../types/collection';
import { detectDuplicatesAndSimilars } from '../../utils/duplicateDetector';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeCustomFieldsForTemplate,
} from '../../utils/normalization';
import {
  ProcessedImageResult,
  processAndStoreImage,
  readStoredMediaBase64,
} from '../media/ImageStorageService';
import { VisionCatalogService } from './VisionCatalogService';

export interface BatchQueueDependencies {
  processImage?: (
    uri: string,
    meta?: { width?: number; height?: number }
  ) => Promise<ProcessedImageResult>;
  analyzePhoto?: (params: {
    imageBase64: string;
    mimeType?: string;
    template: CollectionTemplate;
    config: AiProviderConfig;
    existingItems?: CatalogItem[];
    fileNameHint?: string;
  }) => Promise<VisionExtractionResult>;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function isRetryableError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('rate') ||
    msg.includes('timeout') ||
    msg.includes('network')
  );
}

/**
 * Fila resiliente de importação em lote (projetada para 170+ fotos):
 * - Gera thumbnail + hash SHA-256 antes de acionar a IA
 * - Detecta duplicatas por hash contra o acervo e contra o próprio lote
 * - Respeita rate-limits com delay entre chamadas e retry exponencial
 * - Permite pausar, retomar, revisar/editar rascunhos e salvar aprovados em massa
 */
export class BatchImportQueue {
  private items: BatchQueueItem[] = [];
  private isRunning = false;
  private isPaused = false;
  private listeners = new Set<(items: BatchQueueItem[], progress: BatchQueueProgress) => void>();
  private deps: Required<BatchQueueDependencies>;

  constructor(deps?: BatchQueueDependencies) {
    this.deps = {
      processImage:
        deps?.processImage ||
        ((uri: string, meta?: { width?: number; height?: number }) =>
          processAndStoreImage(uri, {
            sourceWidth: meta?.width,
            sourceHeight: meta?.height,
          })),
      analyzePhoto:
        deps?.analyzePhoto || ((params) => VisionCatalogService.analyzeItemPhoto(params)),
      sleep: deps?.sleep || defaultSleep,
    };
  }

  public subscribe(
    listener: (items: BatchQueueItem[], progress: BatchQueueProgress) => void
  ): () => void {
    this.listeners.add(listener);
    listener(this.getItems(), this.getProgress());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snapshot = this.getItems();
    const progress = this.getProgress();
    for (const listener of this.listeners) {
      listener(snapshot, progress);
    }
  }

  public getItems(): BatchQueueItem[] {
    return this.items.map((i) => ({ ...i }));
  }

  public getProgress(): BatchQueueProgress {
    let completed = 0;
    let readyForReview = 0;
    let approved = 0;
    let duplicatesFlagged = 0;
    let errors = 0;

    for (const item of this.items) {
      if (item.status !== 'queued' && item.status !== 'hashing' && item.status !== 'analyzing') {
        completed++;
      }
      if (item.status === 'ready_for_review') readyForReview++;
      if (item.status === 'approved' || item.approved) approved++;
      if (
        item.status === 'duplicate_detected' ||
        item.duplicateReport?.verdict === 'exact_owned'
      ) {
        duplicatesFlagged++;
      }
      if (item.status === 'error') errors++;
    }

    return {
      total: this.items.length,
      completed,
      readyForReview,
      approved,
      duplicatesFlagged,
      errors,
      isRunning: this.isRunning,
      isPaused: this.isPaused,
    };
  }

  public enqueuePhotos(
    photos: Array<{ uri: string; fileName?: string; width?: number; height?: number }>
  ): BatchQueueItem[] {
    const added: BatchQueueItem[] = photos.map((photo, idx) => ({
      queueId: `bq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${idx}`,
      sourceUri: photo.uri,
      sourceWidth: photo.width,
      sourceHeight: photo.height,
      fileName: photo.fileName,
      status: 'queued',
      draftFields: {},
      draftTags: [],
      draftStatus: 'in_collection',
      attempts: 0,
      approved: false,
    }));
    this.items.push(...added);
    this.notify();
    return added;
  }

  public exportPersistableState(): BatchQueueItem[] {
    return this.items.map((item) => ({
      ...item,
      status:
        item.status === 'hashing' || item.status === 'analyzing' ? 'queued' : item.status,
      visionBase64: undefined,
    }));
  }

  public hydrate(savedItems: BatchQueueItem[]): void {
    if (!Array.isArray(savedItems) || savedItems.length === 0) return;
    this.isRunning = false;
    this.isPaused = false;
    this.items = savedItems.map((item) => ({
      ...item,
      status:
        item.status === 'hashing' || item.status === 'analyzing' ? 'queued' : item.status,
      visionBase64: undefined,
    }));
    this.notify();
  }

  public clearCompletedOrAll(onlyApprovedOrSkipped = false): void {
    if (onlyApprovedOrSkipped) {
      this.items = this.items.filter(
        (i) => !i.approved && i.status !== 'skipped'
      );
    } else {
      this.isPaused = false;
      this.isRunning = false;
      this.items = [];
    }
    this.notify();
  }

  public pause(): void {
    this.isPaused = true;
    this.notify();
  }

  public resume(params: {
    collectionId: string;
    template: CollectionTemplate;
    config: AiProviderConfig;
    existingItems: CatalogItem[];
  }): Promise<void> {
    this.isPaused = false;
    return this.start(params);
  }

  public retryFailed(params: {
    collectionId: string;
    template: CollectionTemplate;
    config: AiProviderConfig;
    existingItems: CatalogItem[];
  }): Promise<void> {
    for (const item of this.items) {
      if (item.status === 'error') {
        item.status = 'queued';
        item.errorMessage = undefined;
      }
    }
    this.isPaused = false;
    this.notify();
    return this.start(params);
  }

  public updateDraftItem(
    queueId: string,
    patch: {
      customFields?: Record<string, CustomFieldValue>;
      codigoBarras?: string;
      status?: BatchQueueItem['draftStatus'];
      approved?: boolean;
    },
    template?: CollectionTemplate,
    existingItems?: CatalogItem[]
  ): void {
    const target = this.items.find((i) => i.queueId === queueId);
    if (!target) return;

    if (patch.customFields) {
      const merged = { ...target.draftFields, ...patch.customFields };
      target.draftFields = template
        ? normalizeCustomFieldsForTemplate(merged as Record<string, unknown>, template)
        : merged;
    }
    if (patch.codigoBarras !== undefined) {
      target.draftBarcode = patch.codigoBarras;
    }
    if (patch.status) {
      target.draftStatus = patch.status;
    }
    if (patch.approved !== undefined) {
      target.approved = patch.approved;
      target.status = patch.approved ? 'approved' : 'ready_for_review';
    }

    if (template && existingItems) {
      target.duplicateReport = detectDuplicatesAndSimilars(
        {
          codigoBarras: target.draftBarcode,
          sha256List: target.mediaAsset ? [target.mediaAsset.sha256] : [],
          customFields: target.draftFields,
        },
        existingItems,
        template
      );
    }

    this.notify();
  }

  public toggleSkip(queueId: string): void {
    const target = this.items.find((i) => i.queueId === queueId);
    if (!target) return;
    if (target.status === 'skipped') {
      target.status = 'ready_for_review';
    } else {
      target.approved = false;
      target.status = 'skipped';
      target.visionBase64 = undefined;
    }
    this.notify();
  }

  public removeItem(queueId: string): void {
    this.items = this.items.filter((i) => i.queueId !== queueId);
    this.notify();
  }

  public approveAllNonDuplicates(): void {
    for (const item of this.items) {
      if (
        item.status === 'ready_for_review' &&
        item.duplicateReport?.verdict !== 'exact_owned'
      ) {
        item.approved = true;
        item.status = 'approved';
      }
    }
    this.notify();
  }

  private isItemPresent(queueId: string): boolean {
    return this.items.some((i) => i.queueId === queueId);
  }

  private async processSingleItem(
    item: BatchQueueItem,
    runningPool: CatalogItem[],
    params: {
      collectionId: string;
      template: CollectionTemplate;
      config: AiProviderConfig;
    }
  ): Promise<void> {
    try {
      item.status = 'hashing';
      this.notify();

      if (!item.mediaAsset || !item.visionBase64) {
        let loadedBase64: string | null = null;
        if (item.mediaAsset) {
          loadedBase64 = await readStoredMediaBase64(item.mediaAsset).catch(() => null);
        }
        if (loadedBase64 && item.mediaAsset) {
          if (!this.isItemPresent(item.queueId)) return;
          item.visionBase64 = loadedBase64;
        } else {
          const processed = await this.deps.processImage(item.sourceUri, {
            width: item.sourceWidth,
            height: item.sourceHeight,
          });
          if (!this.isItemPresent(item.queueId)) return;
          item.mediaAsset = processed.asset;
          item.visionBase64 = processed.visionBase64;
        }
      }

      // Deduplicação instantânea por SHA-256 antes mesmo de gastar token de IA
      const hashDuplicate = detectDuplicatesAndSimilars(
        {
          sha256List: item.mediaAsset ? [item.mediaAsset.sha256] : [],
          customFields: {},
        },
        runningPool,
        params.template
      );

      if (hashDuplicate.verdict === 'exact_owned') {
        item.duplicateReport = hashDuplicate;
        item.status = 'duplicate_detected';
        item.approved = false;
        item.visionBase64 = undefined;
        this.notify();
        return;
      }

      item.status = 'analyzing';
      this.notify();

      let extraction: VisionExtractionResult | null = null;
      let lastError: unknown;
      const maxAttempts = Math.max(1, params.config.batchMaxRetries || 3);

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (this.isPaused || !this.isItemPresent(item.queueId)) break;
        item.attempts = attempt;
        try {
          extraction = await this.deps.analyzePhoto({
            imageBase64: item.visionBase64 || '',
            mimeType: item.mediaAsset?.mimeType || 'image/jpeg',
            template: params.template,
            config: params.config,
            existingItems: runningPool,
            fileNameHint: item.fileName,
          });
          break;
        } catch (err) {
          lastError = err;
          if (attempt < maxAttempts && isRetryableError(err)) {
            const backoff = Math.max(100, (params.config.batchDelayMs || 300) * attempt);
            await this.deps.sleep(backoff);
            continue;
          }
          throw err;
        }
      }

      if (!this.isItemPresent(item.queueId)) return;

      if (this.isPaused) {
        item.status = 'queued';
        this.notify();
        return;
      }

      if (!extraction) {
        throw lastError || new Error('Falha ao extrair metadados da imagem.');
      }

      const filledFieldsCount = Object.keys(extraction.customFields || {}).length;
      if (
        extraction.fallbackUsed &&
        extraction.providerUsed === 'offline' &&
        filledFieldsCount === 0
      ) {
        item.extracted = extraction;
        item.status = 'error';
        item.approved = false;
        item.visionBase64 = undefined;
        item.errorMessage =
          'A IA não conseguiu ler esta foto agora. Toque em "Reanalisar" ou preencha em "Editar".';
        return;
      }

      item.extracted = extraction;
      item.draftFields = extraction.customFields;
      item.draftBarcode = extraction.codigoBarras;
      item.draftTags = extraction.tags;
      item.errorMessage = undefined;
      item.visionBase64 = undefined;

      const report = detectDuplicatesAndSimilars(
        {
          codigoBarras: item.draftBarcode,
          sha256List: item.mediaAsset ? [item.mediaAsset.sha256] : [],
          customFields: item.draftFields,
        },
        runningPool,
        params.template
      );

      item.duplicateReport = report;
      item.status =
        report.verdict === 'exact_owned' ? 'duplicate_detected' : 'ready_for_review';
      item.approved = false;

      // Adiciona rascunho virtual ao pool para detectar duplicatas dentro do mesmo lote
      const syntheticTitle = buildItemDisplayTitle(item.draftFields, params.template);
      runningPool.push({
        id: `batch_virtual_${item.queueId}`,
        collectionId: params.collectionId,
        templateId: params.template.id,
        displayTitle: syntheticTitle,
        status: 'in_collection',
        codigoBarras: item.draftBarcode,
        tags: item.draftTags,
        customFields: item.draftFields,
        media: item.mediaAsset ? [item.mediaAsset] : [],
        searchTokens: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (!this.isItemPresent(item.queueId)) return;
      item.status = 'error';
      item.visionBase64 = undefined;
      item.errorMessage = err instanceof Error ? err.message : String(err);
    }
  }

  /**
   * Reanalisa um único item da fila (ex.: após erro ou fallback offline).
   */
  public async reanalyzeItem(
    queueId: string,
    params: {
      collectionId: string;
      template: CollectionTemplate;
      config: AiProviderConfig;
      existingItems: CatalogItem[];
    }
  ): Promise<void> {
    if (this.isRunning) return;
    const target = this.items.find((i) => i.queueId === queueId);
    if (!target) return;

    this.isRunning = true;
    this.isPaused = false;
    target.status = 'queued';
    target.errorMessage = undefined;
    target.extracted = undefined;
    target.approved = false;
    this.notify();

    const runningPool: CatalogItem[] = [...params.existingItems];
    try {
      await this.processSingleItem(target, runningPool, params);
    } finally {
      this.isRunning = false;
      this.notify();
    }
  }

  /**
   * Inicia o processamento sequencial da fila respeitando rate-limits, retry e pausa.
   */
  public async start(params: {
    collectionId: string;
    template: CollectionTemplate;
    config: AiProviderConfig;
    existingItems: CatalogItem[];
  }): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    this.isPaused = false;
    this.notify();

    // Pool acumulativo: acervo existente + itens já analisados no mesmo lote
    const runningPool: CatalogItem[] = [...params.existingItems];
    const processedIds = new Set<string>();

    try {
      while (!this.isPaused) {
        const item = this.items.find(
          (candidate) => candidate.status === 'queued' && !processedIds.has(candidate.queueId)
        );
        if (!item) break;
        processedIds.add(item.queueId);

        await this.processSingleItem(item, runningPool, params);
        this.notify();

        if (!this.isPaused && params.config.batchDelayMs > 0) {
          await this.deps.sleep(params.config.batchDelayMs);
        }
      }
    } finally {
      this.isRunning = false;
      this.notify();
    }
  }

  /**
   * Converte todos os itens aprovados na revisão em CatalogItem prontos para persistência em lote.
   */
  public buildApprovedCatalogItems(
    collectionId: string,
    template: CollectionTemplate
  ): CatalogItem[] {
    const now = new Date().toISOString();
    const result: CatalogItem[] = [];

    for (const item of this.items) {
      if (!item.approved && item.status !== 'approved') continue;

      const normalizedFields = normalizeCustomFieldsForTemplate(
        item.draftFields as Record<string, unknown>,
        template
      );
      const displayTitle = buildItemDisplayTitle(normalizedFields, template);
      const prepared: CatalogItem = {
        id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        collectionId,
        templateId: template.id,
        displayTitle,
        status: item.draftStatus || 'in_collection',
        codigoBarras: item.draftBarcode,
        tags: item.draftTags,
        confiancaIa: item.extracted?.confiancaIa,
        aiProviderUsed: item.extracted?.providerUsed,
        customFields: normalizedFields,
        media: item.mediaAsset ? [item.mediaAsset] : [],
        searchTokens: [],
        createdAt: now,
        updatedAt: now,
      };
      prepared.searchTokens = buildItemSearchTokens(prepared, template);
      result.push(prepared);
    }

    return result;
  }
}
