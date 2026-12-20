/**
 * Supabase Edge Function: vision-catalog-proxy
 *
 * Proxy seguro de IA Vision Multimodal para o Katalogo (inspirado no padrão do OrdoCompanion).
 * Mantém TODAS as chaves secretas (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY)
 * exclusivamente no servidor do Supabase — nenhuma chave precisa ir no `.env` ou no APK.
 *
 * Cadeia automática de fallback multi-modelo e multi-provedor:
 *   1. Gemini Flash (suporta chaves `AIza...` do AI Studio e `AQ....` do Vertex AI Express)
 *      -> [modelo pedido, gemini-2.5-flash, gemini-flash-lite-latest, gemini-flash-latest]
 *   2. Groq Vision
 *      -> [meta-llama/llama-4-scout-17b-16e-instruct, meta-llama/llama-4-maverick-17b-128e-instruct]
 *   3. OpenRouter Vision
 *      -> [google/gemini-2.5-flash, google/gemini-2.0-flash-exp:free, meta-llama/llama-3.2-11b-vision-instruct:free]
 *
 * Rotas:
 *   - GET: retorna `{ ok: true, configured: { gemini, groq, openrouter } }` (sonda segura)
 *   - POST { preferredProvider?, model?, systemInstruction, userPrompt, imageBase64, mimeType?, testOnly? }
 */

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

type ProxyProvider = 'gemini' | 'groq' | 'openrouter';

const DEFAULT_SIGNATURE_KEY = 'Katalogo::Vision::OfflineFirst::2026';

const BASE_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-katalogo-signature, x-katalogo-timestamp',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-2.5-flash',
  'gemini-flash-latest',
];

const GROQ_FALLBACK_MODELS = [
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
];

const OPENROUTER_FALLBACK_MODELS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'openrouter/free',
];

export interface VisionProxyDeps {
  getEnv?: (key: string) => string | undefined;
  fetchImpl?: typeof fetch;
}

function computeExpectedSignature(
  timestampIso: string,
  provider: string,
  imagePrefix: string
): string {
  const payload = `${timestampIso}|${provider}|${imagePrefix.slice(0, 32)}|${DEFAULT_SIGNATURE_KEY}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;

  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `katalogo_sig_v1_${part1}${part2}`;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...BASE_CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function sanitizeKey(raw?: string): string {
  return (raw || '').replace(/["'`\r\n\t]/g, '').trim();
}

async function callGeminiWithFallbacks(params: {
  apiKey: string;
  requestedModel?: string;
  systemInstruction: string;
  userPrompt: string;
  imageBase64: string;
  mimeType: string;
  testOnly?: boolean;
  fetchFn: typeof fetch;
}): Promise<{ rawText: string; modelUsed: string }> {
  const modelsToTry = Array.from(
    new Set([params.requestedModel || '', ...GEMINI_FALLBACK_MODELS].filter(Boolean))
  );
  const isVertexStyleKey = params.apiKey.startsWith('AQ.');

  let lastErr = 'Gemini indisponível';

  for (const model of modelsToTry) {
    const endpoints = isVertexStyleKey
      ? [
          `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
            model
          )}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
        ]
      : [
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
        ];

    const parts: Array<Record<string, unknown>> = [{ text: params.userPrompt }];
    if (!params.testOnly && params.imageBase64) {
      parts.push({
        inline_data: {
          mime_type: params.mimeType,
          data: params.imageBase64,
        },
      });
    }

    const body = JSON.stringify({
      ...(params.systemInstruction
        ? { systemInstruction: { parts: [{ text: params.systemInstruction }] } }
        : {}),
      contents: [{ role: 'user', parts }],
      generationConfig: params.testOnly
        ? { temperature: 0.1, maxOutputTokens: 16 }
        : { temperature: 0.1, responseMimeType: 'application/json' },
    });

    for (const endpoint of endpoints) {
      let res: Response;
      try {
        res = await params.fetchFn(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal:
            typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(25000)
              : undefined,
        });
      } catch (fetchErr) {
        lastErr = `Gemini(${model}) timeout/rede: ${
          fetchErr instanceof Error ? fetchErr.message : String(fetchErr)
        }`;
        break;
      }

      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (rawText) {
          return { rawText, modelUsed: model };
        }
      }

      const errSnippet = await res.text().catch(() => '');
      lastErr = `Gemini(${model}) HTTP ${res.status}: ${errSnippet.slice(0, 140)}`;
      if (res.status === 429 || res.status === 503 || res.status === 404) {
        break; // tenta próximo modelo
      }
    }
  }

  throw new Error(lastErr);
}

async function callOpenAiCompatibleWithFallbacks(params: {
  provider: 'groq' | 'openrouter';
  apiKey: string;
  requestedModel?: string;
  systemInstruction: string;
  userPrompt: string;
  imageBase64: string;
  mimeType: string;
  testOnly?: boolean;
  fetchFn: typeof fetch;
}): Promise<{ rawText: string; modelUsed: string }> {
  const url =
    params.provider === 'groq'
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://openrouter.ai/api/v1/chat/completions';

  const defaults = params.provider === 'groq' ? GROQ_FALLBACK_MODELS : OPENROUTER_FALLBACK_MODELS;
  const modelsToTry = Array.from(
    new Set([params.requestedModel || '', ...defaults].filter(Boolean))
  );

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.apiKey}`,
  };
  if (params.provider === 'openrouter') {
    headers['X-Title'] = 'Katalogo Vision Proxy';
    headers['HTTP-Referer'] = 'https://katalogo.app';
  }

  const userContent =
    params.testOnly || !params.imageBase64
      ? params.userPrompt
      : [
          { type: 'text', text: params.userPrompt },
          {
            type: 'image_url',
            image_url: { url: `data:${params.mimeType};base64,${params.imageBase64}` },
          },
        ];

  let lastErr = `${params.provider} indisponível`;

  for (const model of modelsToTry) {
    let res: Response;
    try {
      res = await params.fetchFn(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.1,
          ...(params.testOnly ? { max_tokens: 16 } : {}),
          messages: [
            ...(params.systemInstruction
              ? [{ role: 'system', content: params.systemInstruction }]
              : []),
            { role: 'user', content: userContent },
          ],
        }),
        signal:
          typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(25000)
            : undefined,
      });
    } catch (fetchErr) {
      lastErr = `${params.provider}(${model}) timeout/rede: ${
        fetchErr instanceof Error ? fetchErr.message : String(fetchErr)
      }`;
      continue;
    }

    if (res.ok) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = data.choices?.[0]?.message?.content || '';
      if (rawText) {
        return { rawText, modelUsed: model };
      }
    }

    const errSnippet = await res.text().catch(() => '');
    lastErr = `${params.provider}(${model}) HTTP ${res.status}: ${errSnippet.slice(0, 140)}`;
    if (res.status === 401) {
      throw new Error(lastErr);
    }
  }

  throw new Error(lastErr);
}

export async function handleVisionCatalogProxyRequest(
  req: Request,
  deps?: VisionProxyDeps
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: BASE_CORS_HEADERS });
  }

  const getEnv =
    deps?.getEnv ??
    ((key: string) =>
      typeof Deno !== 'undefined' && Deno.env ? Deno.env.get(key) : undefined);
  const fetchFn = deps?.fetchImpl ?? fetch;

  const keys: Record<ProxyProvider, string> = {
    gemini: sanitizeKey(getEnv('GEMINI_API_KEY')),
    groq: sanitizeKey(getEnv('GROQ_API_KEY')),
    openrouter: sanitizeKey(getEnv('OPENROUTER_API_KEY')),
  };

  if (req.method === 'GET') {
    return jsonResponse({
      ok: true,
      configured: {
        gemini: Boolean(keys.gemini),
        groq: Boolean(keys.groq),
        openrouter: Boolean(keys.openrouter),
      },
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Método não suportado.' }, 405);
  }

  let body: Record<string, any> = {};
  try {
    body = (await req.json()) as Record<string, any>;
  } catch {
    return jsonResponse({ ok: false, error: 'Payload JSON inválido.' }, 400);
  }

  const preferredRaw = String(body.preferredProvider || 'gemini').toLowerCase();
  const preferred: ProxyProvider =
    preferredRaw === 'groq' || preferredRaw === 'openrouter' ? preferredRaw : 'gemini';

  const imageBase64 = String(body.imageBase64 || '').replace(
    /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
    ''
  );
  const mimeType = String(body.mimeType || 'image/jpeg');
  const systemInstruction = String(body.systemInstruction || '');
  const userPrompt = String(body.userPrompt || (body.testOnly ? 'Responda apenas OK' : ''));
  const requestedModel = typeof body.model === 'string' ? body.model.trim() : undefined;
  const testOnly = Boolean(body.testOnly);

  // Validação leve de assinatura cliente (dificulta abuso anônimo fora do app)
  const sigHeader = req.headers.get('x-katalogo-signature') || '';
  const tsHeader = req.headers.get('x-katalogo-timestamp') || '';
  if (sigHeader && tsHeader) {
    const expected = computeExpectedSignature(tsHeader, preferred, imageBase64 || 'ping');
    if (sigHeader !== expected) {
      return jsonResponse({ ok: false, error: 'Assinatura de cliente inválida.' }, 403);
    }
  }

  // Cadeia de fallback automática: provedor preferido -> demais provedores configurados no servidor
  const defaultOrder: ProxyProvider[] = ['gemini', 'openrouter', 'groq'];
  const providerChain = Array.from(new Set<ProxyProvider>([preferred, ...defaultOrder])).filter(
    (p) => Boolean(keys[p])
  );

  if (providerChain.length === 0) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Nenhuma chave de IA configurada nos Secrets do Supabase (configure GEMINI_API_KEY, GROQ_API_KEY ou OPENROUTER_API_KEY).',
      },
      503
    );
  }

  const errors: string[] = [];

  for (const provider of providerChain) {
    const isPrimary = provider === preferred;
    try {
      const result =
        provider === 'gemini'
          ? await callGeminiWithFallbacks({
              apiKey: keys.gemini,
              requestedModel: isPrimary ? requestedModel : undefined,
              systemInstruction,
              userPrompt,
              imageBase64,
              mimeType,
              testOnly,
              fetchFn,
            })
          : await callOpenAiCompatibleWithFallbacks({
              provider,
              apiKey: keys[provider],
              requestedModel: isPrimary ? requestedModel : undefined,
              systemInstruction,
              userPrompt,
              imageBase64,
              mimeType,
              testOnly,
              fetchFn,
            });

      return jsonResponse({
        ok: true,
        providerUsed: provider,
        modelUsed: result.modelUsed,
        fallbackUsed: !isPrimary,
        rawText: result.rawText,
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  return jsonResponse(
    {
      ok: false,
      error: `Todos os provedores configurados falharam: ${errors.join(' | ')}`,
    },
    502
  );
}

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve((req: Request) => handleVisionCatalogProxyRequest(req));
}
