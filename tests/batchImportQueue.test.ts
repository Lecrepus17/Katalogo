import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import { BatchImportQueue } from '../src/services/ai/BatchImportQueue';
import { AiProviderConfig } from '../src/types/ai';
import { CatalogItem } from '../src/types/collection';

const BASE_CONFIG: AiProviderConfig = {
  provider: 'gemini',
  apiKey: 'test-key',
  enableOpenFoodFactsFallback: false,
  batchDelayMs: 0,
  batchMaxRetries: 3,
};

test('processa lote com retry em erro 429, detecta duplicata por hash SHA-256 e aprova itens válidos', async () => {
  let analyzeCalls = 0;
  let failedOnce = false;

  const queue = new BatchImportQueue({
    sleep: async () => {},
    processImage: async (uri) => {
      const samePhoto = uri.includes('dup');
      const sha = samePhoto ? 'hash_existing_001' : `hash_${uri.replace(/[^a-z0-9]/gi, '_')}`;
      return {
        asset: {
          id: `media_${sha}`,
          sha256: sha,
          uri,
          thumbnailUri: `${uri}_thumb`,
          mimeType: 'image/jpeg',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
        visionBase64: 'AAAA',
        deduplicatedFromExisting: false,
      };
    },
    analyzePhoto: async ({ fileNameHint }) => {
      analyzeCalls++;
      if (!failedOnce) {
        failedOnce = true;
        throw new Error('Gemini Vision HTTP 429: rate limit exceeded');
      }
      return {
        customFields: {
          marca: 'Monster Energy',
          linha: 'Ultra',
          sabor: fileNameHint?.includes('rosa') ? 'Ultra Rosa' : 'Ultra Violet',
          volumeMl: 473,
        },
        tags: ['energetico'],
        confiancaIa: 0.94,
        providerUsed: 'gemini',
      };
    },
  });

  const existing: CatalogItem[] = [
    {
      id: 'item_old_1',
      collectionId: 'col_1',
      templateId: 'preset_beverage_cans',
      displayTitle: 'Monster Energy Ultra Branca (473mL)',
      status: 'in_collection',
      tags: [],
      customFields: { marca: 'Monster Energy', linha: 'Ultra', sabor: 'Branca', volumeMl: 473 },
      media: [
        {
          id: 'm_old',
          sha256: 'hash_existing_001',
          uri: 'file:///old.jpg',
          thumbnailUri: 'file:///old_t.jpg',
          mimeType: 'image/jpeg',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      searchTokens: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  queue.enqueuePhotos([
    { uri: 'file:///foto1_rosa.jpg', fileName: 'foto1_rosa.jpg' },
    { uri: 'file:///foto2_dup.jpg', fileName: 'foto2_dup.jpg' },
    { uri: 'file:///foto3_violet.jpg', fileName: 'foto3_violet.jpg' },
  ]);

  await queue.start({
    collectionId: 'col_1',
    template: BEVERAGE_CAN_TEMPLATE,
    config: BASE_CONFIG,
    existingItems: existing,
  });

  const items = queue.getItems();
  assert.equal(items.length, 3);
  assert.equal(items[0].status, 'ready_for_review');
  assert.equal(items[0].attempts, 2); // Retry funcionou após 429
  assert.equal(items[1].status, 'duplicate_detected'); // Bloqueada antes de gastar token de IA
  assert.equal(items[2].status, 'ready_for_review');
  assert.equal(analyzeCalls, 3); // 2 tentativas na foto 1 + 1 tentativa na foto 3 (foto 2 pulou IA)

  queue.approveAllNonDuplicates();
  const built = queue.buildApprovedCatalogItems('col_1', BEVERAGE_CAN_TEMPLATE);
  assert.equal(built.length, 2);
  assert.equal(built[0].customFields.sabor, 'Ultra Rosa');
  assert.equal(built[1].customFields.sabor, 'Ultra Violet');
});
