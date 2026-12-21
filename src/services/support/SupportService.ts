import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import { LEGAL_DOCS_UPDATED_AT, LEGAL_URLS } from '../../data/legalDocs';
import {
  computeSupportTicketSignature,
  sanitizeDiscordText,
} from '../../utils/secretObfuscator';
import {
  SupportCategory,
  SupportPrivacyConsent,
  SupportRoutedChannel,
  SupportSeverity,
  SupportSubmitResult,
  SupportTicketPayload,
  SupportTicketRecord,
} from './types';

export const SUPPORT_TICKETS_STORAGE_KEY = '@katalogo:support_tickets_v1';
export const SUPPORT_PRIVACY_CONSENT_KEY = '@katalogo:support_privacy_consent_v1';

export const SUPPORT_CATEGORY_META: Record<
  SupportCategory,
  { label: string; emoji: string; ghLabel: string }
> = {
  bug: { label: 'Bug / Erro Técnico', emoji: '🐛', ghLabel: 'bug' },
  vision_error: { label: 'Erro de IA / Scanner', emoji: '👁️', ghLabel: 'vision' },
  suggestion: { label: 'Sugestão / Melhoria', emoji: '💡', ghLabel: 'enhancement' },
  contact: { label: 'Dúvida / Contato', emoji: '💬', ghLabel: 'question' },
};

export const SUPPORT_SEVERITY_LABELS: Record<SupportSeverity, string> = {
  low: 'Baixo (visual/texto)',
  medium: 'Médio (afeta um fluxo)',
  high: 'Crítico (trava o uso)',
};

export function resolveSupportProxyUrl(
  explicitUrl?: string,
  supabaseUrl?: string
): string {
  const cleanExplicit = (explicitUrl || '').trim().replace(/\/+$/, '');
  if (cleanExplicit) return cleanExplicit;
  const cleanSupa = (supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanSupa) return '';
  return `${cleanSupa}/functions/v1/support-webhook`;
}

export function generateSupportProtocol(nowMs = Date.now()): string {
  const suffix = nowMs.toString(36).toUpperCase().slice(-5);
  return `KAT-${suffix}`;
}

export function buildGitHubIssueUrl(payload: Pick<SupportTicketPayload, 'category' | 'title' | 'description'>): string {
  const meta = SUPPORT_CATEGORY_META[payload.category];
  const title = encodeURIComponent(`[${meta.label}] ${payload.title.trim()}`);
  const body = encodeURIComponent(`${payload.description.trim()}\n\n---\nEnviado pelo Katalogo (${Platform.OS})`);
  return `${LEGAL_URLS.github}/issues/new?labels=${meta.ghLabel}&title=${title}&body=${body}`;
}

export async function listLocalSupportTickets(): Promise<SupportTicketRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(SUPPORT_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SupportTicketRecord[]) : [];
  } catch {
    return [];
  }
}

async function saveLocalSupportTicket(record: SupportTicketRecord): Promise<void> {
  const existing = await listLocalSupportTickets();
  const next = [record, ...existing].slice(0, 30);
  await AsyncStorage.setItem(SUPPORT_TICKETS_STORAGE_KEY, JSON.stringify(next));
}

export async function hasAcceptedSupportPrivacy(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(SUPPORT_PRIVACY_CONSENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<SupportPrivacyConsent>;
    return Boolean(parsed.accepted);
  } catch {
    return false;
  }
}

export async function saveSupportPrivacyConsent(accepted: boolean): Promise<void> {
  const payload: SupportPrivacyConsent = {
    accepted,
    policyVersion: LEGAL_DOCS_UPDATED_AT,
    updatedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(SUPPORT_PRIVACY_CONSENT_KEY, JSON.stringify(payload));
}

export async function submitSupportTicket(
  payload: SupportTicketPayload,
  options?: {
    proxyUrl?: string;
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    fetchImpl?: typeof fetch;
  }
): Promise<SupportSubmitResult> {
  const title = payload.title.trim();
  const description = payload.description.trim();
  const protocol = generateSupportProtocol();
  const createdAt = new Date().toISOString();
  const baseTicket: SupportTicketRecord = {
    ...payload,
    title,
    description,
    id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    protocol,
    status: 'saved_local',
    channelUsed: 'local_fallback',
    createdAt,
  };

  if (title.length < 3 || description.length < 10) {
    return {
      ok: false,
      deliveredRemotely: false,
      protocol,
      channelUsed: 'local_fallback',
      message: 'Informe um título (mín. 3 letras) e uma descrição detalhada (mín. 10 letras).',
      ticket: baseTicket,
    };
  }

  const proxyUrl = resolveSupportProxyUrl(
    options?.proxyUrl ?? process.env.EXPO_PUBLIC_SUPPORT_PROXY_URL,
    options?.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL
  );
  const anonKey = (
    options?.supabaseAnonKey ??
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    ''
  ).trim();
  const fetchFn = options?.fetchImpl ?? fetch;

  if (!proxyUrl) {
    await saveLocalSupportTicket(baseTicket);
    return {
      ok: true,
      deliveredRemotely: false,
      protocol,
      channelUsed: 'local_fallback',
      message:
        'Relato salvo localmente! Você também pode enviá-lo diretamente via GitHub Issues ou e-mail.',
      ticket: baseTicket,
    };
  }

  const timestampIso = new Date().toISOString();
  const safeTitle = sanitizeDiscordText(title, 180);
  const signature = computeSupportTicketSignature(timestampIso, payload.category, safeTitle);

  try {
    const res = await fetchFn(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Katalogo-Signature': signature,
        'X-Katalogo-Timestamp': timestampIso,
        ...(anonKey ? { apikey: anonKey, Authorization: `Bearer ${anonKey}` } : {}),
      },
      body: JSON.stringify({
        protocol,
        category: payload.category,
        severity: payload.severity,
        title: safeTitle,
        description: sanitizeDiscordText(description, 1500),
        contactReturn: payload.contactReturn?.trim() || undefined,
        diagnostics: payload.includeDiagnostics ? payload.diagnostics : undefined,
      }),
    });

    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      rateLimited?: boolean;
      routedChannel?: SupportRoutedChannel;
    };

    if (res.status === 429 || json.rateLimited) {
      return {
        ok: false,
        deliveredRemotely: false,
        protocol,
        channelUsed: 'supabase_proxy',
        rateLimited: true,
        message: json.error || 'Muitos chamados enviados. Aguarde alguns minutos.',
        ticket: { ...baseTicket, lastError: json.error },
      };
    }

    if (res.ok && json.ok) {
      const sent: SupportTicketRecord = {
        ...baseTicket,
        status: 'sent_remote',
        channelUsed: 'supabase_proxy',
        routedChannel: json.routedChannel,
      };
      await saveLocalSupportTicket(sent);
      return {
        ok: true,
        deliveredRemotely: true,
        protocol,
        channelUsed: 'supabase_proxy',
        message: `Chamado ${protocol} enviado com sucesso! Obrigado pelo feedback.`,
        ticket: sent,
      };
    }

    const fallbackTicket: SupportTicketRecord = {
      ...baseTicket,
      lastError: json.error || `HTTP ${res.status}`,
    };
    await saveLocalSupportTicket(fallbackTicket);
    return {
      ok: true,
      deliveredRemotely: false,
      protocol,
      channelUsed: 'local_fallback',
      message:
        'Não foi possível enviar online agora — o relato foi salvo localmente. Você pode tentar abrir no GitHub Issues.',
      ticket: fallbackTicket,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Sem conexão';
    const fallbackTicket: SupportTicketRecord = {
      ...baseTicket,
      lastError: errMsg,
    };
    await saveLocalSupportTicket(fallbackTicket);
    return {
      ok: true,
      deliveredRemotely: false,
      protocol,
      channelUsed: 'local_fallback',
      message:
        'Sem conexão no momento — o relato foi salvo localmente para envio posterior via GitHub ou e-mail.',
      ticket: fallbackTicket,
    };
  }
}

export async function openSupportEmailFallback(
  payload: Pick<SupportTicketPayload, 'title' | 'description' | 'category'>
): Promise<void> {
  const subject = encodeURIComponent(
    `[Katalogo ${SUPPORT_CATEGORY_META[payload.category].label}] ${payload.title.trim() || 'Suporte'}`
  );
  const body = encodeURIComponent(payload.description.trim());
  try {
    await Linking.openURL(`mailto:${LEGAL_URLS.contactEmail}?subject=${subject}&body=${body}`);
  } catch {}
}
