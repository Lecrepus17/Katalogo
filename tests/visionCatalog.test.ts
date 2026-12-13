import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import { lookupBarcodeInCollection, mapOpenFoodFactsToFields } from '../src/services/ai/BarcodeLookupService';
import {
  VisionCatalogService,
  extractOfflineHeuristics,
  sanitizeApiKey,
} from '../src/services/ai/VisionCatalogService';
import { parseVisionCatalogResponse } from '../src/services/ai/VisionJsonParser';
import { buildVisionCatalogPrompt } from '../src/services/ai/VisionPromptBuilder';

test('gera prompt multimodal dinâmico injetando vocabulário de marcas existentes', () => {
  const { systemInstruction, userPrompt } = buildVisionCatalogPrompt({
    template: BEVERAGE_CAN_TEMPLATE,
    existingItems: [
      {
        id: '1',
        collectionId: 'c1',
        templateId: 'preset_beverage_cans',
        displayTitle: 'Monster Energy Ultra',
        status: 'in_collection',
        tags: [],
        customFields: { marca: 'Monster Energy' },
        media: [],
        searchTokens: [],
        createdAt: '',
        updatedAt: '',
      },
    ],
    fileNameHint: 'IMG_monster_mango_473ml.jpg',
  });

  assert.ok(systemInstruction.includes('JSON válido'));
  assert.ok(userPrompt.includes('Monster Energy'));
  assert.ok(userPrompt.includes('volumeMl'));
  assert.ok(userPrompt.includes('IMG_monster_mango_473ml.jpg'));
});

test('parseia resposta JSON envolvida em markdown e normaliza marca + volume', () => {
  const raw = `Aqui está a leitura da lata:\n\`\`\`json
  {
    "customFields": {
      "marca": "monster",
      "linha": "Juice",
      "sabor": "Mango Loco",
      "volumeMl": "16 fl oz",
      "paisOrigem": "Brasil"
    },
    "codigoBarras": "070847035916",
    "tags": ["energetico", "caveira"],
    "confiancaIa": 1.4
  }
  \`\`\``;

  const parsed = parseVisionCatalogResponse(raw, BEVERAGE_CAN_TEMPLATE, 'gemini');
  assert.equal(parsed.customFields.marca, 'Monster Energy');
  assert.equal(parsed.customFields.volumeMl, 473);
  assert.equal(parsed.codigoBarras, '070847035916');
  assert.equal(parsed.confiancaIa, 1); // clamped
  assert.deepEqual(parsed.tags, ['energetico', 'caveira']);
});

test('sanitiza API key e executa heurística offline + OpenFoodFacts mockado', async () => {
  assert.equal(sanitizeApiKey('  "AIzaSyTestKey123"\n '), 'AIzaSyTestKey123');

  const offline = extractOfflineHeuristics({
    template: BEVERAGE_CAN_TEMPLATE,
    fileNameHint: 'monster_ultra_melancia_473ml.jpg',
  });
  assert.equal(offline.providerUsed, 'offline');
  assert.equal(offline.customFields.marca, 'Monster Energy');
  assert.equal(offline.customFields.linha, 'Ultra');
  assert.equal(offline.customFields.volumeMl, 473);

  const offFields = mapOpenFoodFactsToFields(
    {
      status: 1,
      product: {
        brands: 'coca cola',
        product_name_pt: 'Coca-Cola Zero Açúcar',
        quantity: '350 ml',
        countries: 'Brasil',
      },
    },
    BEVERAGE_CAN_TEMPLATE
  );
  assert.equal(offFields.marca, 'Coca-Cola');
  assert.equal(offFields.volumeMl, 350);

  const lookup = await lookupBarcodeInCollection({
    rawBarcode: '7894900011517',
    existingItems: [],
    template: BEVERAGE_CAN_TEMPLATE,
    allowOnlineFallback: true,
    fetchImpl: (async () =>
      ({
        ok: true,
        json: async () => ({
          status: 1,
          product: {
            brands: 'Coca-Cola',
            product_name_pt: 'Coca-Cola Original',
            quantity: '350 ml',
          },
        }),
      }) as Response) as typeof fetch,
  });
  assert.equal(lookup.foundOnline, true);
  assert.equal(lookup.suggestedFields?.marca, 'Coca-Cola');

  const geminiResult = await VisionCatalogService.analyzeItemPhoto({
    imageBase64: 'YWJj',
    template: BEVERAGE_CAN_TEMPLATE,
    config: {
      provider: 'gemini',
      apiKey: 'AIzaTest1234567890',
      enableOpenFoodFactsFallback: true,
      batchDelayMs: 0,
      batchMaxRetries: 1,
    },
    fetchImpl: (async () =>
      ({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      customFields: { marca: 'redbull', sabor: 'Tropical', volumeMl: 250 },
                      confiancaIa: 0.91,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }) as Response) as typeof fetch,
  });
  assert.equal(geminiResult.customFields.marca, 'Red Bull');
  assert.equal(geminiResult.customFields.volumeMl, 250);
});
