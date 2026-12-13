import {
  AiProviderConfig,
  AiProviderId,
  DEFAULT_AI_PROVIDER_MODELS,
  VisionExtractionResult,
} from '../../types/ai';
import {
  CatalogItem,
  CollectionTemplate,
  CustomFieldValue,
} from '../../types/collection';
import {
  normalizeBrandName,
  normalizeVolumeMl,
  stripAccentsAndNormalize,
} from '../../utils/normalization';
import { buildVisionCatalogPrompt } from './VisionPromptBuilder';
import { parseVisionCatalogResponse } from './VisionJsonParser';

export function sanitizeApiKey(key?: string | null): string {
  if (!key || typeof key !== 'string') return '';
  return key
    .replace(/^["'`]|["'`]$/g, '')
    .replace(/["'`]/g, '')
    .replace(/[\r\n\t]/g, '')
    .trim();
}

export function validateProviderConfig(config: AiProviderConfig): {
  ok: boolean;
  reason?: string;
} {
  if (config.provider === 'offline' || config.provider === 'ollama') {
    return { ok: true };
  }
  const cleanKey = sanitizeApiKey(config.apiKey);
  if (!cleanKey) {
    return {
      ok: false,
      reason: `Chave de API não configurada para o provedor ${config.provider}.`,
    };
  }
  return { ok: true };
}

/**
 * Motor de heurística 100% offline: extrai pistas do nome do arquivo (ex: "monster_ultra_473ml.jpg"),
 * aproveita marcas/volumes frequentes da coleção e garante catalogação funcional sem internet.
 */
export function extractOfflineHeuristics(params: {
  template: CollectionTemplate;
  existingItems?: CatalogItem[];
  fileNameHint?: string;
}): VisionExtractionResult {
  const { template, existingItems = [], fileNameHint = '' } = params;
  const fields: Record<string, CustomFieldValue> = {};
  const tags: string[] = ['offline'];

  const cleanHint = fileNameHint
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  if (template.presetId === 'preset_beverage_cans') {
    const normHint = stripAccentsAndNormalize(cleanHint);
    const knownTokens = [
      'monster',
      'coca cola',
      'coca',
      'red bull',
      'guarana',
      'pepsi',
      'fanta',
      'sprite',
      'heineken',
      'reign',
      'rockstar',
      'baly',
      'tnt',
    ];

    let detectedBrand = '';
    for (const token of knownTokens) {
      if (normHint.includes(token)) {
        detectedBrand = normalizeBrandName(token);
        break;
      }
    }

    if (!detectedBrand && existingItems.length > 0) {
      for (const item of existingItems) {
        const b = item.customFields.marca;
        if (typeof b === 'string' && normHint.includes(stripAccentsAndNormalize(b))) {
          detectedBrand = b;
          break;
        }
      }
    }

    if (detectedBrand) {
      fields.marca = detectedBrand;
    }

    const volMatch = cleanHint.match(/(\d{3,4})\s*ml|\b(269|310|330|350|355|473|500)\b/i);
    if (volMatch) {
      const ml = normalizeVolumeMl(volMatch[1] || volMatch[2]);
      if (ml) fields.volumeMl = ml;
    }

    if (normHint.includes('ultra')) fields.linha = 'Ultra';
    else if (normHint.includes('zero')) fields.linha = 'Zero Açúcar';
    else if (normHint.includes('juice')) fields.linha = 'Juice';

    if (cleanHint) {
      const residual = cleanHint
        .replace(/monster|energy|coca|cola|red|bull|ultra|zero|\d+\s*ml/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (residual.length >= 2) {
        fields.sabor = residual;
      }
    }
  } else if (cleanHint) {
    const primaryKey = template.titleFieldKeys[0];
    if (primaryKey) fields[primaryKey] = cleanHint;
  }

  const filledCount = Object.keys(fields).length;
  return {
    customFields: fields,
    tags,
    confiancaIa: filledCount >= 2 ? 0.55 : 0.3,
    providerUsed: 'offline',
    notes:
      filledCount > 0
        ? 'Extraído localmente via heurística offline; revise os campos antes de salvar.'
        : 'Modo offline ativo: preencha os campos manualmente.',
  };
}

export class VisionCatalogService {
  public static async analyzeItemPhoto(params: {
    imageBase64: string;
    mimeType?: string;
    template: CollectionTemplate;
    config: AiProviderConfig;
    existingItems?: CatalogItem[];
    fileNameHint?: string;
    fetchImpl?: typeof fetch;
  }): Promise<VisionExtractionResult> {
    const {
      imageBase64,
      mimeType = 'image/jpeg',
      template,
      config,
      existingItems = [],
      fileNameHint,
    } = params;

    if (config.provider === 'offline') {
      return extractOfflineHeuristics({ template, existingItems, fileNameHint });
    }

    const validation = validateProviderConfig(config);
    if (!validation.ok) {
      throw new Error(validation.reason);
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const { systemInstruction, userPrompt } = buildVisionCatalogPrompt({
      template,
      existingItems,
      fileNameHint,
    });
    const fetcher = params.fetchImpl || fetch;
    const model = config.model?.trim() || DEFAULT_AI_PROVIDER_MODELS[config.provider];
    const apiKey = sanitizeApiKey(config.apiKey);

    if (config.provider === 'gemini') {
      return this.callGeminiVision({
        apiKey,
        model,
        systemInstruction,
        userPrompt,
        imageBase64: cleanBase64,
        mimeType,
        template,
        fetcher,
      });
    }

    if (config.provider === 'ollama') {
      return this.callOllamaVision({
        baseUrl: config.ollamaBaseUrl || 'http://localhost:11434',
        model,
        systemInstruction,
        userPrompt,
        imageBase64: cleanBase64,
        template,
        fetcher,
      });
    }

    // OpenRouter e Groq compartilham o protocolo OpenAI Chat Completions Multimodal
    return this.callOpenAiCompatibleVision({
      provider: config.provider,
      apiKey,
      model,
      systemInstruction,
      userPrompt,
      imageBase64: cleanBase64,
      mimeType,
      template,
      fetcher,
    });
  }

  private static async callGeminiVision(params: {
    apiKey: string;
    model: string;
    systemInstruction: string;
    userPrompt: string;
    imageBase64: string;
    mimeType: string;
    template: CollectionTemplate;
    fetcher: typeof fetch;
  }): Promise<VisionExtractionResult> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      params.model
    )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

    const response = await params.fetcher(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              { text: params.userPrompt },
              {
                inline_data: {
                  mime_type: params.mimeType,
                  data: params.imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Gemini Vision HTTP ${response.status}: ${errText.slice(0, 180)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return parseVisionCatalogResponse(rawText, params.template, 'gemini');
  }

  private static async callOpenAiCompatibleVision(params: {
    provider: Exclude<AiProviderId, 'gemini' | 'ollama' | 'offline'>;
    apiKey: string;
    model: string;
    systemInstruction: string;
    userPrompt: string;
    imageBase64: string;
    mimeType: string;
    template: CollectionTemplate;
    fetcher: typeof fetch;
  }): Promise<VisionExtractionResult> {
    const url =
      params.provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    };
    if (params.provider === 'openrouter') {
      headers['X-Title'] = 'Katalogo Vision';
    }

    const response = await params.fetcher(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: params.model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: params.systemInstruction },
          {
            role: 'user',
            content: [
              { type: 'text', text: params.userPrompt },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${params.mimeType};base64,${params.imageBase64}`,
                },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`${params.provider} Vision HTTP ${response.status}: ${errText.slice(0, 180)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content || '';
    return parseVisionCatalogResponse(rawText, params.template, params.provider);
  }

  private static async callOllamaVision(params: {
    baseUrl: string;
    model: string;
    systemInstruction: string;
    userPrompt: string;
    imageBase64: string;
    template: CollectionTemplate;
    fetcher: typeof fetch;
  }): Promise<VisionExtractionResult> {
    const cleanBase = params.baseUrl.replace(/\/+$/, '');
    const response = await params.fetcher(`${cleanBase}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: params.model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: params.systemInstruction },
          {
            role: 'user',
            content: params.userPrompt,
            images: [params.imageBase64],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Ollama Vision HTTP ${response.status}: ${errText.slice(0, 180)}`);
    }

    const data = (await response.json()) as { message?: { content?: string } };
    const rawText = data.message?.content || '';
    return parseVisionCatalogResponse(rawText, params.template, 'ollama');
  }
}
