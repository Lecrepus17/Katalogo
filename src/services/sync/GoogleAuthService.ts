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

export interface GoogleAuthResult {
  ok: boolean;
  accessToken?: string;
  expiresIn?: number;
  message: string;
}

export function getGoogleRedirectUri(): string {
  return AuthSession.makeRedirectUri({
    scheme: 'com.katalogo.app',
    path: 'oauthredirect',
  });
}

/**
 * Executa o fluxo OAuth 2.0 ao vivo com o Google para obter um Bearer Token do Google Drive (`drive.file`).
 * - Na Web, usa implicit token grant (sem client secret no navegador).
 * - No Android/iOS, usa Authorization Code + PKCE e troca o código pelo access_token via `exchangeCodeAsync`.
 */
export async function authenticateWithGoogleDrive(
  clientId: string
): Promise<GoogleAuthResult> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    return {
      ok: false,
      message:
        'Configure o Google OAuth Client ID (ou EXPO_PUBLIC_GOOGLE_CLIENT_ID) antes de conectar com o Google Drive.',
    };
  }

  try {
    const redirectUri = getGoogleRedirectUri();
    const useImplicitWeb = Platform.OS === 'web';

    const request = new AuthSession.AuthRequest({
      clientId: trimmedClientId,
      scopes: GOOGLE_DRIVE_SCOPES,
      redirectUri,
      responseType: useImplicitWeb
        ? AuthSession.ResponseType.Token
        : AuthSession.ResponseType.Code,
      usePKCE: !useImplicitWeb,
      extraParams: {
        prompt: 'consent',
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

    // Web (ResponseType.Token) devolve access_token diretamente em authentication ou params
    const directToken = result.authentication?.accessToken || result.params?.access_token;
    if (directToken) {
      return {
        ok: true,
        accessToken: directToken,
        expiresIn: result.authentication?.expiresIn,
        message: 'Conta Google conectada! Pronto para sincronizar metadados e fotos.',
      };
    }

    // Native PKCE (ResponseType.Code): troca o authorization code por access_token
    const authCode = result.params?.code;
    if (!authCode) {
      return {
        ok: false,
        message: 'Google OAuth não retornou código de autorização nem access_token.',
      };
    }

    const tokenRes = await AuthSession.exchangeCodeAsync(
      {
        clientId: trimmedClientId,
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

    return {
      ok: true,
      accessToken: tokenRes.accessToken,
      expiresIn: tokenRes.expiresIn,
      message: 'Conta Google conectada via PKCE! Pronto para sincronizar.',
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
