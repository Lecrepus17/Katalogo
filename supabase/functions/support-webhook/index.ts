/**
 * Supabase Edge Function: support-webhook
 *
 * Proxy seguro para recebimento de chamados da Central de Suporte do Katalogo e
 * encaminhamento ao Discord Webhook sem nunca expor URLs de Webhook no APK/Web.
 */

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

export type SupportRoutedChannel = 'errors' | 'improvements' | 'default';

const SIGNATURE_SECRET = 'Katalogo::Vision::OfflineFirst::2026';
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX_REQUESTS = 5;

const ipRequestHistory = new Map<string, number[]>();

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://katalogo.expo.app',
  'https://katalogo.vercel.app',
  'http://localhost:8081',
  'http://localhost:19006',
  'http://127.0.0.1:8081',
];

const BASE_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-katalogo-signature, x-katalogo-timestamp',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

export function parseAllowedOrigins(rawEnv?: string): string[] {
  if (!rawEnv || !rawEnv.trim()) return DEFAULT_ALLOWED_ORIGINS;
  const parsed = rawEnv
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_ORIGINS;
}

export function isOriginAllowed(
  origin: string | null | undefined,
  allowedOrigins: string[]
): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  return allowedOrigins.includes(normalized);
}

export function resolveCorsHeaders(
  origin: string | null | undefined,
  allowedOrigins: string[]
): { allowed: boolean; headers: Record<string, string> } {
  const allowed = isOriginAllowed(origin, allowedOrigins);
  if (!allowed) return { allowed: false, headers: { ...BASE_CORS_HEADERS } };
  const headers: Record<string, string> = { ...BASE_CORS_HEADERS };
  if (origin && origin.trim()) {
    headers['Access-Control-Allow-Origin'] = origin.trim();
  }
  return { allowed: true, headers };
}

export function computeExpectedSupportSignature(
  timestampIso: string,
  category: string,
  title: string
): string {
  const payload = `${timestampIso}|${category}|${title.slice(0, 64)}|${SIGNATURE_SECRET}`;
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
  return `katalogo_sup_v1_${part1}${part2}`;
}

export function sanitizeWebhookText(input: string, maxLength = 1500): string {
  const cleaned = String(input || '')
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere')
    .replace(/<@&\d+>/g, '[cargo]')
    .replace(/<@!?\d+>/g, '[menção]')
    .trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned;
}

export async function hashClientIp(
  clientIp: string,
  salt = 'KatalogoSupportRateLimitSalt::2026'
): Promise<string> {
  const input = `${salt}::${clientIp}`;
  try {
    const subtle = (globalThis as unknown as { crypto?: Crypto })?.crypto?.subtle;
    if (subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(input);
      const digest = await subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {}
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function resetIpRateLimitHistory(): void {
  ipRequestHistory.clear();
}

function checkMemoryRateLimit(ipHash: string, nowMs: number): boolean {
  const windowStart = nowMs - RATE_LIMIT_WINDOW_MS;
  const recent = (ipRequestHistory.get(ipHash) || []).filter((ts) => ts > windowStart);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipRequestHistory.set(ipHash, recent);
    return false;
  }
  recent.push(nowMs);
  ipRequestHistory.set(ipHash, recent);
  return true;
}

function resolveChannel(category: string): SupportRoutedChannel {
  if (category === 'bug' || category === 'vision_error') return 'errors';
  if (category === 'suggestion') return 'improvements';
  return 'default';
}

export interface SupportWebhookDeps {
  getEnv?: (key: string) => string | undefined;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

export async function handleSupportWebhookRequest(
  req: Request,
  deps?: SupportWebhookDeps
): Promise<Response> {
  const getEnv =
    deps?.getEnv ??
    ((key: string) =>
      typeof Deno !== 'undefined' && Deno.env ? Deno.env.get(key) : undefined);
  const fetchFn = deps?.fetchImpl ?? fetch;
  const nowMs = deps?.nowMs?.() ?? Date.now();

  const allowedOrigins = parseAllowedOrigins(getEnv('SUPPORT_ALLOWED_ORIGINS'));
  const origin = req.headers.get('origin') || req.headers.get('Origin');
  const { allowed, headers: corsHeaders } = resolveCorsHeaders(origin, allowedOrigins);

  const jsonRes = (payload: unknown, status: number) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  if (!allowed) {
    return jsonRes({ ok: false, error: 'Origem não autorizada.' }, 403);
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonRes({ ok: false, error: 'Método não suportado.' }, 405);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonRes({ ok: false, error: 'JSON inválido.' }, 400);
  }

  const category = String(body.category || '').trim();
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const protocol = String(body.protocol || `KAT-${nowMs}`).trim();

  if (!category || !title || !description) {
    return jsonRes({ ok: false, error: 'Campos obrigatórios ausentes.' }, 400);
  }

  // Valida assinatura determinística do cliente
  const sigHeader = req.headers.get('x-katalogo-signature') || '';
  const tsHeader = req.headers.get('x-katalogo-timestamp') || '';
  const expectedSig = computeExpectedSupportSignature(tsHeader, category, title);
  if (!sigHeader || !tsHeader || sigHeader !== expectedSig) {
    return jsonRes({ ok: false, error: 'Assinatura inválida.' }, 401);
  }

  // Rate-limit por IP hash (sem persistir IP bruto)
  const rawIp =
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.headers.get('cf-connecting-ip') ||
    'unknown';
  const ipHash = await hashClientIp(rawIp);
  if (!checkMemoryRateLimit(ipHash, nowMs)) {
    return jsonRes(
      { ok: false, error: 'Muitos chamados enviados. Aguarde alguns minutos.', rateLimited: true },
      429
    );
  }

  // Registra rate-limit no Postgres (opcional, quando service role estiver presente)
  const supabaseUrl = (getEnv('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const serviceRole = (getEnv('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (supabaseUrl && serviceRole) {
    fetchFn(`${supabaseUrl}/rest/v1/support_rate_limits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRole,
        Authorization: `Bearer ${serviceRole}`,
      },
      body: JSON.stringify({ ip_hash: ipHash }),
    }).catch(() => {});
  }

  const routedChannel = resolveChannel(category);
  const webhookUrl =
    (routedChannel === 'errors'
      ? getEnv('DISCORD_BUGS_WEBHOOK_URL')
      : routedChannel === 'improvements'
      ? getEnv('DISCORD_SUGGESTIONS_WEBHOOK_URL')
      : undefined) || getEnv('DISCORD_SUPPORT_WEBHOOK_URL');

  if (!webhookUrl || !webhookUrl.trim()) {
    return jsonRes({ ok: false, error: 'Webhook de suporte não configurado no servidor.' }, 503);
  }

  const safeTitle = sanitizeWebhookText(title, 180);
  const safeDesc = sanitizeWebhookText(description, 1500);
  const safeContact = sanitizeWebhookText(String(body.contactReturn || ''), 120);
  const severity = sanitizeWebhookText(String(body.severity || 'medium'), 20);
  const diagnostics =
    body.diagnostics && typeof body.diagnostics === 'object'
      ? (body.diagnostics as Record<string, unknown>)
      : null;

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    { name: 'Protocolo', value: protocol, inline: true },
    { name: 'Categoria', value: category, inline: true },
    { name: 'Severidade', value: severity, inline: true },
  ];
  if (safeContact) {
    fields.push({ name: 'Contato', value: safeContact, inline: false });
  }
  if (diagnostics) {
    const diagText = sanitizeWebhookText(
      `v${String(diagnostics.appVersion || '?')} • ${String(diagnostics.platform || '?')} • ${String(
        diagnostics.collectionsCount ?? '?'
      )} col / ${String(diagnostics.itemsCount ?? '?')} itens • IA: ${String(
        diagnostics.aiProvider || '?'
      )}`,
      400
    );
    fields.push({ name: 'Diagnóstico', value: diagText, inline: false });
  }

  const discordPayload = {
    username: 'Katalogo Suporte',
    allowed_mentions: { parse: [] as string[] },
    embeds: [
      {
        title: `[${category.toUpperCase()}] ${safeTitle}`,
        description: safeDesc,
        color:
          routedChannel === 'errors'
            ? 0xef4444
            : routedChannel === 'improvements'
            ? 0x3b82f6
            : 0x10b981,
        fields,
        timestamp: new Date(nowMs).toISOString(),
      },
    ],
  };

  try {
    const discordRes = await fetchFn(webhookUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(discordPayload),
    });
    if (!discordRes.ok) {
      return jsonRes(
        { ok: false, error: `Falha ao encaminhar chamado (${discordRes.status}).` },
        502
      );
    }
    return jsonRes({ ok: true, protocol, routedChannel }, 200);
  } catch {
    return jsonRes({ ok: false, error: 'Erro de rede ao encaminhar chamado.' }, 502);
  }
}

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve((req: Request) => handleSupportWebhookRequest(req));
}
