import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_OAUTH_DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'openid',
  'profile',
  'email',
];

/** Renova proativamente 3 minutos antes do access_token de 1h do Google expirar */
export const TOKEN_REFRESH_MARGIN_MS = 3 * 60 * 1000;

export interface GoogleAuthSession {
  accessToken: string;
  refreshToken?: string;
  /** Timestamp UNIX em milissegundos de expiração do accessToken atual */
  expiresAt?: number;
  userEmail?: string;
  connectedAt?: string;
}

export interface GoogleAuthResult {
  ok: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  expiresAt?: number;
  userEmail?: string;
  session?: GoogleAuthSession;
  message: string;
}

export interface EnsureTokenResult {
  ok: boolean;
  accessToken?: string;
  session: GoogleAuthSession;
  refreshed: boolean;
  /** True quando o Google revogou o refresh_token (invalid_grant) e exige novo login manual */
  requiresReauth?: boolean;
  message?: string;
}

export function getGoogleRedirectUri(): string {
  return AuthSession.makeRedirectUri({
    scheme: 'com.katalogo.app',
    path: 'oauthredirect',
  });
}

/**
 * Verifica se o access_token atual ainda é válido com folga de segurança (`TOKEN_REFRESH_MARGIN_MS`).
 */
export function isGoogleAccessTokenFresh(
  session: Pick<GoogleAuthSession, 'accessToken' | 'expiresAt'>,
  nowMs = Date.now()
): boolean {
  if (!session.accessToken?.trim()) return false;
  if (!session.expiresAt) return true;
  return session.expiresAt - nowMs > TOKEN_REFRESH_MARGIN_MS;
}

async function fetchGoogleUserEmail(accessToken: string): Promise<string | undefined> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { email?: string };
    return json.email || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Executa o fluxo OAuth 2.0 ao vivo com o Google priorizando máxima duração da sessão:
 * - No Android/iOS (PKCE) e na Web quando `clientSecret` é fornecido: usa Authorization Code +
 *   `access_type=offline` + `prompt=consent`, obtendo `refresh_token` permanente para renovação silenciosa.
 * - Na Web sem `clientSecret`: usa token grant e grava o e-mail (`login_hint`) para renovação silenciosa (`prompt=none`).
 */
export async function authenticateWithGoogleDrive(
  clientId: string,
  options?: { clientSecret?: string }
): Promise<GoogleAuthResult> {
  const trimmedClientId = clientId.trim();
  const trimmedSecret = options?.clientSecret?.trim() || '';

  if (!trimmedClientId) {
    return {
      ok: false,
      message:
        'Configure o Google OAuth Client ID (ou EXPO_PUBLIC_GOOGLE_CLIENT_ID) antes de conectar com o Google Drive.',
    };
  }

  try {
    const redirectUri = getGoogleRedirectUri();
    // Usa fluxo Code + access_type=offline no Mobile (PKCE sem secret) e também na Web se o usuário forneceu Client Secret
    const useCodeWithOfflineRefresh = Platform.OS !== 'web' || Boolean(trimmedSecret);

    const request = new AuthSession.AuthRequest({
      clientId: trimmedClientId,
      scopes: GOOGLE_DRIVE_SCOPES,
      redirectUri,
      responseType: useCodeWithOfflineRefresh
        ? AuthSession.ResponseType.Code
        : AuthSession.ResponseType.Token,
      usePKCE: useCodeWithOfflineRefresh,
      extraParams: useCodeWithOfflineRefresh
        ? {
            access_type: 'offline',
            prompt: 'consent',
            include_granted_scopes: 'true',
          }
        : {
            include_granted_scopes: 'true',
          },
    });

    const result = await request.promptAsync(GOOGLE_OAUTH_DISCOVERY);

    if (result.type === 'cancel' || result.type === 'dismiss') {
      return {
        ok: false,
        message: 'Login com Google cancelado pelo usuário.',
      };
    }

    if (result.type !== 'success') {
      return {
        ok: false,
        message:
          result.type === 'error'
            ? result.error?.message || 'Erro retornado pelo Google OAuth.'
            : 'Não foi possível concluir a autenticação com o Google.',
      };
    }

    const nowMs = Date.now();
    const connectedAt = new Date(nowMs).toISOString();

    // Web Implicit (ResponseType.Token) devolve access_token diretamente
    const directToken = result.authentication?.accessToken || result.params?.access_token;
    if (directToken && !useCodeWithOfflineRefresh) {
      const expiresIn =
        result.authentication?.expiresIn ||
        (result.params?.expires_in ? Number(result.params.expires_in) : 3600);
      const expiresAt = nowMs + expiresIn * 1000;
      const userEmail = await fetchGoogleUserEmail(directToken);
      const session: GoogleAuthSession = {
        accessToken: directToken,
        expiresAt,
        userEmail,
        connectedAt,
      };
      return {
        ok: true,
        accessToken: directToken,
        expiresIn,
        expiresAt,
        userEmail,
        session,
        message:
          'Conta Google conectada! A renovação silenciosa foi ativada (para sessão permanente com Refresh Token no PC, informe também o Client Secret opcional).',
      };
    }

    // Authorization Code + PKCE (+ access_type=offline): troca code por access_token + refresh_token
    const authCode = result.params?.code;
    if (!authCode) {
      // Fallback caso o provedor tenha devolvido token direto
      if (directToken) {
        const expiresIn = result.authentication?.expiresIn || 3600;
        const expiresAt = nowMs + expiresIn * 1000;
        const userEmail = await fetchGoogleUserEmail(directToken);
        const session: GoogleAuthSession = {
          accessToken: directToken,
          expiresAt,
          userEmail,
          connectedAt,
        };
        return {
          ok: true,
          accessToken: directToken,
          expiresIn,
          expiresAt,
          userEmail,
          session,
          message: 'Conta Google conectada!',
        };
      }
      return {
        ok: false,
        message: 'Google OAuth não retornou código de autorização nem access_token.',
      };
    }

    const tokenRes = await AuthSession.exchangeCodeAsync(
      {
        clientId: trimmedClientId,
        ...(trimmedSecret ? { clientSecret: trimmedSecret } : {}),
        code: authCode,
        redirectUri,
        extraParams: request.codeVerifier
          ? { code_verifier: request.codeVerifier }
          : undefined,
      },
      GOOGLE_OAUTH_DISCOVERY
    );

    if (!tokenRes.accessToken) {
      return {
        ok: false,
        message: 'Troca de código OAuth não retornou access_token válido.',
      };
    }

    const expiresIn = tokenRes.expiresIn || 3600;
    const expiresAt = nowMs + expiresIn * 1000;
    const userEmail = await fetchGoogleUserEmail(tokenRes.accessToken);
    const session: GoogleAuthSession = {
      accessToken: tokenRes.accessToken,
      refreshToken: tokenRes.refreshToken,
      expiresAt,
      userEmail,
      connectedAt,
    };

    return {
      ok: true,
      accessToken: tokenRes.accessToken,
      refreshToken: tokenRes.refreshToken,
      expiresIn,
      expiresAt,
      userEmail,
      session,
      message: tokenRes.refreshToken
        ? 'Conta Google conectada com sessão persistente (Refresh Token salvo com segurança para renovação automática)!'
        : 'Conta Google conectada via PKCE! Pronto para sincronizar.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Falha inesperada ao iniciar o login OAuth com o Google.',
    };
  }
}

/**
 * Renova silenciosamente o access_token do Google usando o `refresh_token` salvo (sem pedir login ao usuário).
 */
export async function refreshGoogleAccessToken(params: {
  clientId: string;
  refreshToken: string;
  clientSecret?: string;
}): Promise<{
  ok: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  requiresReauth?: boolean;
  message: string;
}> {
  const clientId = params.clientId.trim();
  const refreshToken = params.refreshToken.trim();
  const clientSecret = params.clientSecret?.trim() || '';

  if (!clientId || !refreshToken) {
    return {
      ok: false,
      message: 'Client ID ou Refresh Token ausente para renovação silenciosa.',
    };
  }

  try {
    const refreshed = await AuthSession.refreshAsync(
      {
        clientId,
        refreshToken,
        ...(clientSecret ? { clientSecret } : {}),
      },
      GOOGLE_OAUTH_DISCOVERY
    );

    if (!refreshed.accessToken) {
      return {
        ok: false,
        message: 'Google não retornou um novo access_token na renovação.',
      };
    }

    const expiresIn = refreshed.expiresIn || 3600;
    const expiresAt = Date.now() + expiresIn * 1000;

    return {
      ok: true,
      accessToken: refreshed.accessToken,
      // Preserva o refreshToken original caso o Google não envie um rotacionado
      refreshToken: refreshed.refreshToken || refreshToken,
      expiresAt,
      message: 'Sessão Google renovada automaticamente com sucesso.',
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isRevoked =
      rawMsg.toLowerCase().includes('invalid_grant') ||
      rawMsg.toLowerCase().includes('revoked') ||
      rawMsg.toLowerCase().includes('expired or revoked');

    return {
      ok: false,
      requiresReauth: isRevoked,
      message: isRevoked
        ? 'O Refresh Token do Google expirou ou foi revogado. Toque em "Reconectar Google" (dica: publique a tela OAuth como "Em produção" no Google Cloud para evitar expiração em 7 dias).'
        : `Não foi possível renovar a sessão Google agora: ${rawMsg}`,
    };
  }
}

/**
 * Tenta renovação silenciosa na Web via `prompt=none` + `login_hint` aproveitando a sessão do Google já aberta no navegador.
 */
async function attemptSilentWebTokenRenewal(
  clientId: string,
  userEmail?: string
): Promise<{ ok: boolean; accessToken?: string; expiresAt?: number }> {
  if (Platform.OS !== 'web' || !clientId.trim()) {
    return { ok: false };
  }
  try {
    const request = new AuthSession.AuthRequest({
      clientId: clientId.trim(),
      scopes: GOOGLE_DRIVE_SCOPES,
      redirectUri: getGoogleRedirectUri(),
      responseType: AuthSession.ResponseType.Token,
      usePKCE: false,
      extraParams: {
        prompt: 'none',
        include_granted_scopes: 'true',
        ...(userEmail ? { login_hint: userEmail } : {}),
      },
    });
    const res = await request.promptAsync(GOOGLE_OAUTH_DISCOVERY);
    if (res.type === 'success') {
      const token = res.authentication?.accessToken || res.params?.access_token;
      if (token) {
        const expiresIn =
          res.authentication?.expiresIn ||
          (res.params?.expires_in ? Number(res.params.expires_in) : 3600);
        return {
          ok: true,
          accessToken: token,
          expiresAt: Date.now() + expiresIn * 1000,
        };
      }
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

/**
 * Garante um `accessToken` válido do Google antes de qualquer operação no Drive:
 * 1. Se o token atual ainda está fresco (com folga de 3 min) e `!forceRefresh`, reutiliza sem chamar a rede.
 * 2. Se houver `refreshToken`, renova silenciosamente em segundo plano sem incomodar o usuário.
 * 3. Na Web sem `refreshToken`, tenta renovação silenciosa (`prompt=none` + `login_hint`).
 * 4. Nunca apaga o `refreshToken` em falhas de rede/offline.
 */
export async function ensureValidGoogleAccessToken(params: {
  session: GoogleAuthSession;
  clientId: string;
  clientSecret?: string;
  forceRefresh?: boolean;
  nowMs?: number;
}): Promise<EnsureTokenResult> {
  const { session, clientId, clientSecret, forceRefresh = false } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (!forceRefresh && isGoogleAccessTokenFresh(session, nowMs)) {
    return {
      ok: true,
      accessToken: session.accessToken,
      session,
      refreshed: false,
    };
  }

  // Estratégia 1: Refresh Token persistente (funciona indefinidamente em segundo plano)
  if (session.refreshToken && clientId.trim()) {
    const refreshed = await refreshGoogleAccessToken({
      clientId,
      refreshToken: session.refreshToken,
      clientSecret,
    });
    if (refreshed.ok && refreshed.accessToken) {
      const nextSession: GoogleAuthSession = {
        ...session,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken || session.refreshToken,
        expiresAt: refreshed.expiresAt,
      };
      return {
        ok: true,
        accessToken: nextSession.accessToken,
        session: nextSession,
        refreshed: true,
        message: refreshed.message,
      };
    }

    return {
      ok: false,
      session,
      refreshed: false,
      requiresReauth: refreshed.requiresReauth,
      message: refreshed.message,
    };
  }

  // Estratégia 2: Renovação silenciosa no navegador (Web sem Refresh Token)
  if (Platform.OS === 'web' && clientId.trim()) {
    const silent = await attemptSilentWebTokenRenewal(clientId, session.userEmail);
    if (silent.ok && silent.accessToken) {
      const nextSession: GoogleAuthSession = {
        ...session,
        accessToken: silent.accessToken,
        expiresAt: silent.expiresAt,
      };
      return {
        ok: true,
        accessToken: nextSession.accessToken,
        session: nextSession,
        refreshed: true,
        message: 'Sessão Google renovada silenciosamente no navegador.',
      };
    }
  }

  // Token colado manualmente sem expiresAt ou expirado sem refreshToken
  if (!forceRefresh && session.accessToken?.trim() && !session.expiresAt) {
    return {
      ok: true,
      accessToken: session.accessToken,
      session,
      refreshed: false,
    };
  }

  return {
    ok: false,
    session,
    refreshed: false,
    requiresReauth: true,
    message:
      'Seu token temporário do Google expirou. Toque em "Conectar com Google (OAuth)" para renovar.',
  };
}
