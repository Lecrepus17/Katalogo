import {
  AI_PROVIDER_FALLBACK_MODELS,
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
import {
  computeKatalogoProxySignature,
  deobfuscateSecret,
} from '../../utils/secretObfuscator';
import { buildVisionCatalogPrompt } from './VisionPromptBuilder';
import { parseVisionCatalogResponse } from './VisionJsonParser';

export const DEFAULT_VISION_PROXY_FUNCTION_PATH = '/functions/v1/vision-catalog-proxy';

export function sanitizeApiKey(key?: string | null): string {
  if (!key || typeof key !== 'string') return '';
  return deobfuscateSecret(key)
    .replace(/^["'`]|["'`]$/g, '')
    .replace(/["'`]/g, '')
    .replace(/[\r\n\t]/g, '')
    .trim();
}

/**
 * Valida chaves do Google Gemini no padrão OrdoCompanion:
 * aceita chaves do Google AI Studio (`AIza...`), Vertex AI Express (`AQ....`) e valores ofuscados (`obf:v1:...`).
 */
export function validateGeminiApiKey(key?: string | null): boolean {
  const clean = sanitizeApiKey(key);
  if (!clean) return false;
  return /^(?:AIza[A-Za-z0-9_-]{10,64}|AQ\.[A-Za-z0-9_.-]{15,120})$/.test(clean);
}

/**
 * Resolve a URL completa da Edge Function `vision-catalog-proxy` a partir da URL do projeto Supabase.
 */
export function resolveSupabaseVisionProxyUrl(
  explicitProxyUrl?: string,
  supabaseProjectUrl?: string
): string {
  const direct = (explicitProxyUrl || '').trim().replace(/\/+$/, '');
  if (direct) return direct;

  const base = (supabaseProjectUrl || process.env.EXPO_PUBLIC_SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');
  if (!base) return '';
  return `${base}${DEFAULT_VISION_PROXY_FUNCTION_PATH}`;
}

export function canUseSupabaseVisionProxy(config: AiProviderConfig): boolean {
  if (config.provider === 'offline' || config.provider === 'ollama') return false;
  if (config.useSupabaseProxy === false) return false;
  return Boolean(resolveSupabaseVisionProxyUrl(config.supabaseProxyUrl));
}

export function validateProviderConfig(config: AiProviderConfig): {
  ok: boolean;
  reason?: string;
} {
  if (config.provider === 'offline' || config.provider === 'ollama') {
    return { ok: true };
  }
  const cleanKey = sanitizeApiKey(config.apiKey);
  if (cleanKey) {
    if (config.provider === 'gemini' && !validateGeminiApiKey(cleanKey)) {
      return {
        ok: false,
        reason:
          'Formato de chave Gemini inválido. Use uma chave AIza... (AI Studio) ou AQ.... (Vertex AI).',
      };
    }
    return { ok: true };
  }
  if (canUseSupabaseVisionProxy(config)) {
    return { ok: true };
  }
  return {
    ok: false,
    reason: `Configure o serviço de IA ou informe uma chave pessoal de API para ${config.provider}.`,
  };
}

/**
 * Identifica nomes genéricos gerados por câmera/galeria/lote (ex.: "camera.jpg", "IMG_20261220_152010.jpg",
 * "lote_1.jpg", "1000038122.jpg", UUIDs) para evitar que virem pistas falsas de sabor ou nome no fallback/prompt.
 */
export function isGenericMediaFilename(rawName?: string): boolean {
  if (!rawName || typeof rawName !== 'string') return true;
  const withoutExt = rawName.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  if (!withoutExt) return true;
  const normalized = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!normalized) return true;

  const exactGeneric = new Set([
    'camera',
    'galeria',
    'gallery',
    'photo',
    'foto',
    'image',
    'imagem',
    'lote',
    'capture',
    'captura',
    'screenshot',
    'untitled',
    'temp',
    'tmp',
    'file',
    'arquivo',
    'download',
  ]);
  if (exactGeneric.has(normalized)) return true;

  // Padrão UUID
  if (/^[0-9a-f]{8} [0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{12}$/.test(normalized)) {
    return true;
  }
  // Apenas números, espaços ou datas curtas (ex.: "1000038122", "20261220 152010")
  if (/^[\d\s]+$/.test(normalized)) return true;
  // Prefixos comuns de câmera/WhatsApp/lote seguidos apenas por números/datas/WA
  if (
    /^(?:img|pxl|dcim|dsc|vid|mvimg|lote|foto|photo|image|imagem|screenshot|capture|whatsapp image|received|wa)(?:\s+(?:wa|\d+))*$/.test(
      normalized
    )
  ) {
    return true;
  }
  // Nome curto com apenas um prefixo genérico + token alfanumérico curto sem palavras reais
  if (/^(?:img|dsc|pxl)\s+[a-z0-9]{1,3}\d+$/.test(normalized)) return true;

  return false;
}

/**
 * Motor de heurística 100% offline: extrai pistas do nome do arquivo apenas quando for descritivo
 * (ex: "monster_ultra_473ml.jpg"), ignorando nomes genéricos de câmera/galeria.
 */
export function extractOfflineHeuristics(params: {
  template: CollectionTemplate;
  existingItems?: CatalogItem[];
  fileNameHint?: string;
  fallbackReason?: string;
}): VisionExtractionResult {
  const { template, existingItems = [], fileNameHint = '', fallbackReason } = params;
  const fields: Record<string, CustomFieldValue> = {};
  const tags: string[] = ['offline'];

  const isGenericName = isGenericMediaFilename(fileNameHint);
  const cleanHint = isGenericName
    ? ''
    : fileNameHint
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
    if (normHint) {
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
    }

    if (detectedBrand) {
      fields.marca = detectedBrand;
    }

    const volMatch = cleanHint
      ? cleanHint.match(/(\d{3,4})\s*ml|\b(269|310|330|350|355|473|500)\b/i)
      : null;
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
    confiancaIa: filledCount >= 2 ? 0.55 : filledCount === 1 ? 0.3 : 0,
    providerUsed: 'offline',
    fallbackUsed: Boolean(fallbackReason),
    notes: fallbackReason
      ? `IA indisponível no momento (${fallbackReason}). Preencha ou revise os campos manualmente.`
      : filledCount > 0
      ? 'Sugestão local a partir do nome do arquivo; revise os campos antes de salvar.'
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
      if (config.offlineFallback) {
        return extractOfflineHeuristics({
          template,
          existingItems,
          fileNameHint,
          fallbackReason: validation.reason,
        });
      }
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
    const personalApiKey = sanitizeApiKey(config.apiKey);
    const proxyUrl = resolveSupabaseVisionProxyUrl(config.supabaseProxyUrl);

    try {
      // Prioridade 1 (Padrão APK seguro): Proxy Supabase quando não há chave pessoal digitada
      if (!personalApiKey && config.provider !== 'ollama' && canUseSupabaseVisionProxy(config)) {
        return await this.callSupabaseVisionProxy({
          proxyUrl,
          supabaseAnonKey: config.supabaseAnonKey || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
          preferredProvider: config.provider,
          model,
          systemInstruction,
          userPrompt,
          imageBase64: cleanBase64,
          mimeType,
          template,
          fetcher,
        });
      }

      if (config.provider === 'gemini') {
        return await this.callGeminiVision({
          apiKey: personalApiKey,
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
        return await this.callOllamaVision({
          baseUrl: config.ollamaBaseUrl || 'http://localhost:11434',
          model,
          systemInstruction,
          userPrompt,
          imageBase64: cleanBase64,
          template,
          fetcher,
        });
      }

      return await this.callOpenAiCompatibleVision({
        provider: config.provider,
        apiKey: personalApiKey,
        model,
        systemInstruction,
        userPrompt,
        imageBase64: cleanBase64,
        mimeType,
        template,
        fetcher,
      });
    } catch (err) {
      if (config.offlineFallback) {
        return extractOfflineHeuristics({
          template,
          existingItems,
          fileNameHint,
          fallbackReason: err instanceof Error ? err.message : 'Falha de rede',
        });
      }
      throw err;
    }
  }

  /**
   * Testa a conexão com o provedor ativo (Proxy Supabase, chave pessoal Gemini/Groq/OpenRouter ou Ollama).
   */
  public static async testConnection(
    config: AiProviderConfig,
    fetchImpl: typeof fetch = fetch
  ): Promise<{ ok: boolean; message: string }> {
    if (config.provider === 'offline') {
      return {
        ok: true,
        message: 'Modo Offline pronto para uso local sem chave de API!',
      };
    }

    const validation = validateProviderConfig(config);
    if (!validation.ok) {
      return { ok: false, message: validation.reason || 'Configuração de IA incompleta.' };
    }

    const personalKey = sanitizeApiKey(config.apiKey);
    const proxyUrl = resolveSupabaseVisionProxyUrl(config.supabaseProxyUrl);

    try {
      if (!personalKey && config.provider !== 'ollama' && canUseSupabaseVisionProxy(config)) {
        const ts = new Date().toISOString();
        const sig = computeKatalogoProxySignature(ts, config.provider, 'ping');
        const anon = (config.supabaseAnonKey || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Katalogo-Timestamp': ts,
          'X-Katalogo-Signature': sig,
        };
        if (anon) {
          headers.apikey = anon;
          headers.Authorization = `Bearer ${anon}`;
        }

        const res = await fetchImpl(proxyUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            preferredProvider: config.provider,
            model: config.model?.trim() || DEFAULT_AI_PROVIDER_MODELS[config.provider],
            userPrompt: 'Responda apenas: OK',
            testOnly: true,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          providerUsed?: string;
          modelUsed?: string;
          fallbackUsed?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            message: data.error || `Proxy Supabase retornou HTTP ${res.status}.`,
          };
        }
        const fbNote = data.fallbackUsed ? ' [Fallback automático acionado]' : '';
        return {
          ok: true,
          message: `Proxy Supabase validado! Provedor: ${data.providerUsed} (${data.modelUsed})${fbNote}.`,
        };
      }

      if (config.provider === 'ollama') {
        const cleanBase = (config.ollamaBaseUrl || 'http://localhost:11434').replace(/\/+$/, '');
        const res = await fetchImpl(`${cleanBase}/api/tags`);
        if (!res.ok) {
          return { ok: false, message: `Ollama respondeu HTTP ${res.status} em ${cleanBase}.` };
        }
        return { ok: true, message: `Ollama local conectado com sucesso em ${cleanBase}!` };
      }

      if (config.provider === 'gemini') {
        const modelsToTry = Array.from(
          new Set([config.model?.trim() || '', ...AI_PROVIDER_FALLBACK_MODELS.gemini].filter(Boolean))
        );
        const isVertexKey = personalKey.startsWith('AQ.');
        let lastErr = 'Falha ao conectar ao Gemini.';

        for (const model of modelsToTry) {
          const urls = isVertexKey
            ? [
                `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
                  model
                )}:generateContent?key=${encodeURIComponent(personalKey)}`,
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
                  model
                )}:generateContent?key=${encodeURIComponent(personalKey)}`,
              ]
            : [
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
                  model
                )}:generateContent?key=${encodeURIComponent(personalKey)}`,
              ];

          for (const url of urls) {
            const res = await fetchImpl(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: 'Responda apenas: OK' }] }],
                generationConfig: { maxOutputTokens: 10 },
              }),
            });
            if (res.ok) {
              return {
                ok: true,
                message: `Gemini conectado com sucesso (${model})!`,
              };
            }
            const errTxt = await res.text().catch(() => '');
            lastErr = `Gemini HTTP ${res.status}: ${errTxt.slice(0, 140)}`;
            if (res.status === 429 || res.status === 503 || res.status === 404) break;
          }
        }
        return { ok: false, message: lastErr };
      }

      // Groq ou OpenRouter
      const endpoint =
        config.provider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : 'https://openrouter.ai/api/v1/chat/completions';
      const fallbackModels = AI_PROVIDER_FALLBACK_MODELS[config.provider];
      const modelsToTry = Array.from(
        new Set([config.model?.trim() || '', ...fallbackModels].filter(Boolean))
      );

      let lastErr = `Erro ao conectar a ${config.provider}.`;
      for (const model of modelsToTry) {
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${personalKey}`,
            ...(config.provider === 'openrouter' ? { 'X-Title': 'Katalogo Vision' } : {}),
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: 'OK' }],
            max_tokens: 5,
          }),
        });
        if (res.ok) {
          return {
            ok: true,
            message: `${config.provider.toUpperCase()} validado com sucesso (${model})!`,
          };
        }
        const errTxt = await res.text().catch(() => '');
        lastErr = `${config.provider} HTTP ${res.status}: ${errTxt.slice(0, 140)}`;
        if (res.status === 401) break;
      }
      return { ok: false, message: lastErr };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Falha de rede ao testar IA.',
      };
    }
  }

  private static async callSupabaseVisionProxy(params: {
    proxyUrl: string;
    supabaseAnonKey?: string;
    preferredProvider: Exclude<AiProviderId, 'ollama' | 'offline'>;
    model: string;
    systemInstruction: string;
    userPrompt: string;
    imageBase64: string;
    mimeType: string;
    template: CollectionTemplate;
    fetcher: typeof fetch;
  }): Promise<VisionExtractionResult> {
    const timestampIso = new Date().toISOString();
    const signature = computeKatalogoProxySignature(
      timestampIso,
      params.preferredProvider,
      params.imageBase64 || 'empty'
    );
    const anonKey = (params.supabaseAnonKey || '').trim();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Katalogo-Timestamp': timestampIso,
      'X-Katalogo-Signature': signature,
    };
    if (anonKey) {
      headers.apikey = anonKey;
      headers.Authorization = `Bearer ${anonKey}`;
    }

    const response = await params.fetcher(params.proxyUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        preferredProvider: params.preferredProvider,
        model: params.model,
        systemInstruction: params.systemInstruction,
        userPrompt: params.userPrompt,
        imageBase64: params.imageBase64,
        mimeType: params.mimeType,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      providerUsed?: AiProviderId;
      modelUsed?: string;
      fallbackUsed?: boolean;
      rawText?: string;
      error?: string;
    };

    if (!response.ok || !data.ok || !data.rawText) {
      throw new Error(
        data.error || `Supabase Vision Proxy HTTP ${response.status}`
      );
    }

    const providerUsed = data.providerUsed || params.preferredProvider;
    const parsed = parseVisionCatalogResponse(data.rawText, params.template, providerUsed);
    return {
      ...parsed,
      modelUsed: data.modelUsed,
      fallbackUsed: Boolean(data.fallbackUsed),
      usedSupabaseProxy: true,
    };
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
    const modelsToTry = Array.from(
      new Set([params.model, ...AI_PROVIDER_FALLBACK_MODELS.gemini].filter(Boolean))
    );
    const isVertexStyleKey = params.apiKey.startsWith('AQ.');
    let lastError = 'Gemini Vision indisponível.';

    const body = JSON.stringify({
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
    });

    for (const currentModel of modelsToTry) {
      const endpoints = isVertexStyleKey
        ? [
            `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
              currentModel
            )}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
              currentModel
            )}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
          ]
        : [
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
              currentModel
            )}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
          ];

      for (const endpoint of endpoints) {
        const response = await params.fetcher(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });

        if (response.ok) {
          const data = (await response.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const parsed = parseVisionCatalogResponse(rawText, params.template, 'gemini');
          return {
            ...parsed,
            modelUsed: currentModel,
            fallbackUsed: currentModel !== params.model,
          };
        }

        const errText = await response.text().catch(() => '');
        lastError = `Gemini Vision HTTP ${response.status}: ${errText.slice(0, 180)}`;
        if (response.status === 429 || response.status === 503 || response.status === 404) {
          break; // tenta próximo modelo de fallback
        }
      }
    }

    throw new Error(lastError);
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

    const modelsToTry = Array.from(
      new Set([params.model, ...AI_PROVIDER_FALLBACK_MODELS[params.provider]].filter(Boolean))
    );

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    };
    if (params.provider === 'openrouter') {
      headers['X-Title'] = 'Katalogo Vision';
    }

    let lastError = `${params.provider} Vision indisponível.`;

    for (const currentModel of modelsToTry) {
      const response = await params.fetcher(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: currentModel,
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

      if (response.ok) {
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawText = data.choices?.[0]?.message?.content || '';
        const parsed = parseVisionCatalogResponse(rawText, params.template, params.provider);
        return {
          ...parsed,
          modelUsed: currentModel,
          fallbackUsed: currentModel !== params.model,
        };
      }

      const errText = await response.text().catch(() => '');
      lastError = `${params.provider} Vision HTTP ${response.status}: ${errText.slice(0, 180)}`;
      if (response.status === 401) {
        throw new Error(lastError);
      }
      if (response.status === 429 || response.status === 503 || response.status === 404) {
        continue;
      }
    }

    throw new Error(lastError);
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
    const parsed = parseVisionCatalogResponse(rawText, params.template, 'ollama');
    return {
      ...parsed,
      modelUsed: params.model,
    };
  }
}
