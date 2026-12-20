import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import { lookupBarcodeInCollection, mapOpenFoodFactsToFields } from '../src/services/ai/BarcodeLookupService';
import {
  VisionCatalogService,
  extractOfflineHeuristics,
  isGenericMediaFilename,
  sanitizeApiKey,
  validateGeminiApiKey,
} from '../src/services/ai/VisionCatalogService';
import { AI_PROVIDER_FALLBACK_MODELS, DEFAULT_AI_PROVIDER_MODELS } from '../src/types/ai';
import { parseVisionCatalogResponse } from '../src/services/ai/VisionJsonParser';
import { buildVisionCatalogPrompt } from '../src/services/ai/VisionPromptBuilder';
import { obfuscateSecret } from '../src/utils/secretObfuscator';
import { handleVisionCatalogProxyRequest } from '../supabase/functions/vision-catalog-proxy/index';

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

test('valida chaves Gemini AIza/AQ/ofuscadas, chama Proxy Supabase sem chave no cliente e aplica fallback offline', async () => {
  assert.equal(validateGeminiApiKey('AIzaSyFakeKey1234567890'), true);
  assert.equal(validateGeminiApiKey('AQ.Ab8RN6FakeTestKey1234567890'), true);
  assert.equal(validateGeminiApiKey(obfuscateSecret('AQ.Ab8RN6FakeTestKey1234567890')), true);
  assert.equal(validateGeminiApiKey('chave-invalida'), false);

  // 1. Padrão APK sem chave no cliente -> chama Edge Function Supabase com assinatura X-Katalogo-Signature
  let capturedHeaders: Record<string, string> = {};
  const proxyResult = await VisionCatalogService.analyzeItemPhoto({
    imageBase64: 'YWJjZGVm',
    template: BEVERAGE_CAN_TEMPLATE,
    config: {
      provider: 'gemini',
      apiKey: '',
      useSupabaseProxy: true,
      supabaseProxyUrl: 'https://demo.supabase.co/functions/v1/vision-catalog-proxy',
      supabaseAnonKey: 'anon-public-key',
      offlineFallback: true,
      enableOpenFoodFactsFallback: true,
      batchDelayMs: 0,
      batchMaxRetries: 1,
    },
    fetchImpl: (async (_url: any, init?: any) => {
      capturedHeaders = (init?.headers || {}) as Record<string, string>;
      return new Response(
        JSON.stringify({
          ok: true,
          providerUsed: 'groq',
          modelUsed: 'meta-llama/llama-4-scout-17b-16e-instruct',
          fallbackUsed: true,
          rawText: JSON.stringify({
            customFields: { marca: 'monster', sabor: 'Ultra Rosa', volumeMl: 473 },
            confiancaIa: 0.88,
          }),
        }),
        { status: 200 }
      );
    }) as typeof fetch,
  });

  assert.equal(proxyResult.usedSupabaseProxy, true);
  assert.equal(proxyResult.providerUsed, 'groq');
  assert.equal(proxyResult.fallbackUsed, true);
  assert.equal(proxyResult.customFields.marca, 'Monster Energy');
  assert.ok(capturedHeaders['X-Katalogo-Signature']?.startsWith('katalogo_sig_v1_'));
  assert.equal(capturedHeaders.apikey, 'anon-public-key');

  // 2. Falha total de rede com offlineFallback=true cai graciosamente na heurística offline
  const offlineFallbackRes = await VisionCatalogService.analyzeItemPhoto({
    imageBase64: 'YWJj',
    fileNameHint: 'monster_ultra_473ml.jpg',
    template: BEVERAGE_CAN_TEMPLATE,
    config: {
      provider: 'gemini',
      apiKey: '',
      useSupabaseProxy: true,
      supabaseProxyUrl: 'https://demo.supabase.co/functions/v1/vision-catalog-proxy',
      offlineFallback: true,
      enableOpenFoodFactsFallback: true,
      batchDelayMs: 0,
      batchMaxRetries: 1,
    },
    fetchImpl: (async () => {
      throw new Error('Network request failed');
    }) as typeof fetch,
  });

  assert.equal(offlineFallbackRes.providerUsed, 'offline');
  assert.equal(offlineFallbackRes.fallbackUsed, true);
  assert.equal(offlineFallbackRes.customFields.marca, 'Monster Energy');
});

test('Edge Function vision-catalog-proxy executa fallback automático Gemini (429) -> Groq Vision (200)', async () => {
  const envMap: Record<string, string> = {
    GEMINI_API_KEY: 'AQ.Ab8RN6FakeServerSecret1234567890',
    GROQ_API_KEY: 'gsk_fake_server_secret',
    OPENROUTER_API_KEY: 'sk-or-v1-fake',
  };

  // GET probe
  const probeRes = await handleVisionCatalogProxyRequest(
    new Request('https://demo.supabase.co/functions/v1/vision-catalog-proxy', { method: 'GET' }),
    { getEnv: (k) => envMap[k] }
  );
  const probeJson = (await probeRes.json()) as any;
  assert.equal(probeJson.ok, true);
  assert.deepEqual(probeJson.configured, { gemini: true, groq: true, openrouter: true });

  // POST: Gemini retorna 429, proxy cai automaticamente para Groq Vision
  const postRes = await handleVisionCatalogProxyRequest(
    new Request('https://demo.supabase.co/functions/v1/vision-catalog-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preferredProvider: 'gemini',
        systemInstruction: 'Retorne JSON',
        userPrompt: 'Analise a lata',
        imageBase64: 'YWJj',
        mimeType: 'image/jpeg',
      }),
    }),
    {
      getEnv: (k) => envMap[k],
      fetchImpl: (async (url: any) => {
        const u = String(url);
        if (u.includes('googleapis.com')) {
          return new Response('Rate limit exceeded', { status: 429 });
        }
        if (u.includes('openrouter.ai')) {
          return new Response('Rate limit exceeded', { status: 429 });
        }
        if (u.includes('api.groq.com')) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      customFields: { marca: 'Monster Energy', sabor: 'Mango Loco', volumeMl: 473 },
                      confiancaIa: 0.94,
                    }),
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response('unexpected', { status: 500 });
      }) as typeof fetch,
    }
  );

  assert.equal(postRes.status, 200);
  const postJson = (await postRes.json()) as any;
  assert.equal(postJson.ok, true);
  assert.equal(postJson.providerUsed, 'groq');
  assert.equal(postJson.fallbackUsed, true);
  assert.ok(postJson.rawText.includes('Mango Loco'));
});

test('ignora nomes genéricos de câmera/lote na heurística offline e no prompt + usa modelos Groq Vision válidos', () => {
  const genericNames = [
    'camera.jpg',
    'galeria.jpg',
    'lote_1.jpg',
    'IMG_20261220_152010.jpg',
    '1000038122.jpg',
    'WhatsApp Image 2026-12-20.jpg',
  ];

  for (const name of genericNames) {
    assert.equal(isGenericMediaFilename(name), true, `Esperava genérico: ${name}`);
    const offline = extractOfflineHeuristics({
      template: BEVERAGE_CAN_TEMPLATE,
      fileNameHint: name,
      fallbackReason: 'timeout',
    });
    assert.equal(Object.keys(offline.customFields).length, 0, `Não deveria preencher sabor para ${name}`);
    assert.equal(offline.confiancaIa, 0);

    const prompt = buildVisionCatalogPrompt({
      template: BEVERAGE_CAN_TEMPLATE,
      fileNameHint: name,
    });
    assert.equal(
      prompt.userPrompt.includes('Pista opcional do nome do arquivo'),
      false,
      `Prompt não deveria incluir nome genérico ${name}`
    );
  }

  // Nomes descritivos continuam funcionando normalmente
  assert.equal(isGenericMediaFilename('monster_ultra_melancia_473ml.jpg'), false);
  assert.equal(isGenericMediaFilename('IMG_monster_mango_473ml.jpg'), false);

  // Modelos Groq configurados devem ser os multimodais válidos
  assert.equal(DEFAULT_AI_PROVIDER_MODELS.groq, 'meta-llama/llama-4-scout-17b-16e-instruct');
  assert.ok(
    AI_PROVIDER_FALLBACK_MODELS.groq.includes('meta-llama/llama-4-maverick-17b-128e-instruct')
  );
});
