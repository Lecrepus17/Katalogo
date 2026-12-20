import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

export const APP_VERSION_MANIFEST_URL =
  'https://raw.githubusercontent.com/Lecrepus17/Katalogo/main/version.json';
export const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/Lecrepus17/Katalogo/releases/latest';
export const GITHUB_RELEASES_PAGE_URL =
  'https://github.com/Lecrepus17/Katalogo/releases';
export const GITHUB_RELEASES_LATEST_URL =
  'https://github.com/Lecrepus17/Katalogo/releases/latest';

export const DISMISSED_UPDATE_VERSION_KEY = '@katalogo:dismissed_update_version';
export const DISMISSED_UPDATE_TIME_KEY = '@katalogo:dismissed_update_time';
export const LAST_UPDATE_CHECK_KEY = '@katalogo:last_update_check_time';

const DISMISS_DURATION_MS = 24 * 60 * 60 * 1000;

export interface InstalledAppInfo {
  version: string;
  versionCode: number;
  platform: string;
}

export interface RemoteVersionManifest {
  version: string;
  versionCode?: number;
  minVersion?: string;
  releaseName?: string;
  releaseDate?: string;
  releasedAt?: string;
  downloadUrl?: string;
  apkUrl?: string;
  webUrl?: string;
  changelog?: string[] | string;
  highlights?: string[] | string;
  forceUpdate?: boolean;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  content_type?: string;
  size?: number;
}

export interface GitHubReleaseResponse {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseDate?: string;
  changelog: string[];
  downloadUrl: string;
  apkUrl?: string;
  webUrl?: string;
  isMandatory: boolean;
  isDismissed: boolean;
}

export interface AppUpdateCheckResult {
  ok: boolean;
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion?: string;
  apkUrl?: string;
  downloadUrl?: string;
  message: string;
}

/**
 * Lê a versão e o versionCode do app configurado em `app.json` via `expo-constants`.
 */
export function getInstalledAppInfo(): InstalledAppInfo {
  const cfg = Constants.expoConfig;
  const version = cfg?.version || '0.3.0';
  const versionCode =
    typeof cfg?.android?.versionCode === 'number' ? cfg.android.versionCode : 1;
  return {
    version,
    versionCode,
    platform: Platform.OS,
  };
}

/**
 * Compara duas versões SemVer (`a` vs `b`), incluindo sufixos de pré-lançamento (`-beta.N`, `-rc.N`).
 * Retorna `1` se `a > b`, `-1` se `a < b`, e `0` se forem iguais.
 */
export function compareSemver(a: string, b: string): number {
  const clean1 = (a || '').trim().replace(/^v/i, '');
  const clean2 = (b || '').trim().replace(/^v/i, '');

  const dashIdx1 = clean1.indexOf('-');
  const dashIdx2 = clean2.indexOf('-');
  const core1 = dashIdx1 >= 0 ? clean1.slice(0, dashIdx1) : clean1;
  const core2 = dashIdx2 >= 0 ? clean2.slice(0, dashIdx2) : clean2;
  const pre1 = dashIdx1 >= 0 ? clean1.slice(dashIdx1 + 1).trim() : '';
  const pre2 = dashIdx2 >= 0 ? clean2.slice(dashIdx2 + 1).trim() : '';

  const parseCore = (core: string) =>
    core.split('.').map((part) => {
      const n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });

  const pa = parseCore(core1);
  const pb = parseCore(core2);
  const len = Math.max(pa.length, pb.length, 3);

  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }

  if (pre1 && pre2) {
    const preParts1 = pre1.split('.');
    const preParts2 = pre2.split('.');
    const maxPreLength = Math.max(preParts1.length, preParts2.length);

    for (let i = 0; i < maxPreLength; i++) {
      const seg1 = preParts1[i];
      const seg2 = preParts2[i];
      if (seg1 === undefined) return -1;
      if (seg2 === undefined) return 1;

      const isNum1 = /^\d+$/.test(seg1);
      const isNum2 = /^\d+$/.test(seg2);
      if (isNum1 && isNum2) {
        const n1 = Number(seg1);
        const n2 = Number(seg2);
        if (n1 > n2) return 1;
        if (n1 < n2) return -1;
      } else {
        const lower1 = seg1.toLowerCase();
        const lower2 = seg2.toLowerCase();
        if (lower1 > lower2) return 1;
        if (lower1 < lower2) return -1;
      }
    }
  }

  return 0;
}

export const compareSemVer = compareSemver;

/**
 * Formata changelog vindo como array ou texto markdown em lista limpa de itens.
 */
export function normalizeChangelog(changelog: string[] | string | undefined): string[] {
  if (!changelog) return [];
  if (Array.isArray(changelog)) {
    return changelog
      .map((item) => String(item).replace(/^[•\-\*]\s*/, '').trim())
      .filter(Boolean);
  }

  return changelog
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('##') && !line.startsWith('#'))
    .map((line) => line.replace(/^[•\-\*]\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Serviço completo de verificação e redirecionamento de atualizações (padrão OrdoCompanion).
 */
export class AppUpdateCheckerService {
  private manifestUrl: string;
  private githubApiUrl: string;
  private customFetch?: typeof fetch;

  constructor(
    manifestUrl: string = APP_VERSION_MANIFEST_URL,
    githubApiUrl: string = GITHUB_RELEASES_API_URL,
    fetchImpl?: typeof fetch
  ) {
    this.manifestUrl = manifestUrl;
    this.githubApiUrl = githubApiUrl;
    this.customFetch = fetchImpl;
  }

  private getFetch(): typeof fetch {
    return this.customFetch ?? globalThis.fetch;
  }

  /**
   * Indica se a plataforma atual deve exibir avisos/modais automáticos de atualização (APK/Nativo).
   * Na Web/PWA, atualizações são entregues automaticamente pelo servidor/Service Worker.
   */
  public shouldAutoPromptForUpdates(platformOs: string = Platform.OS): boolean {
    return platformOs !== 'web';
  }

  /**
   * Retorna a versão instalada atualmente no aplicativo.
   */
  public getCurrentVersion(): string {
    return getInstalledAppInfo().version;
  }

  /**
   * Verifica se o usuário dispensou uma versão específica recentemente (janela de 24 horas).
   */
  public async isUpdateDismissed(targetVersion: string): Promise<boolean> {
    try {
      const dismissedVersion = await AsyncStorage.getItem(DISMISSED_UPDATE_VERSION_KEY);
      if (dismissedVersion !== targetVersion) {
        return false;
      }

      const dismissedTimeStr = await AsyncStorage.getItem(DISMISSED_UPDATE_TIME_KEY);
      if (!dismissedTimeStr) return false;

      const dismissedTime = parseInt(dismissedTimeStr, 10);
      if (!Number.isFinite(dismissedTime)) return false;

      return Date.now() - dismissedTime < DISMISS_DURATION_MS;
    } catch {
      return false;
    }
  }

  /**
   * Marca uma versão como dispensada ("Lembrar mais tarde").
   */
  public async dismissUpdate(targetVersion: string): Promise<void> {
    try {
      await AsyncStorage.setItem(DISMISSED_UPDATE_VERSION_KEY, targetVersion);
      await AsyncStorage.setItem(DISMISSED_UPDATE_TIME_KEY, Date.now().toString());
    } catch {}
  }

  /**
   * Limpa qualquer dispensa salva.
   */
  public async clearDismissedUpdate(): Promise<void> {
    try {
      await AsyncStorage.removeItem(DISMISSED_UPDATE_VERSION_KEY);
      await AsyncStorage.removeItem(DISMISSED_UPDATE_TIME_KEY);
    } catch {}
  }

  /**
   * Consulta o `version.json` no GitHub e, em caso de falha, usa a API oficial do GitHub Releases.
   */
  public async fetchRemoteManifest(): Promise<RemoteVersionManifest | null> {
    const fetchFn = this.getFetch();

    // 1. Tentar version.json primeiro (rápido e sem rate limit)
    const manifestController =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const manifestTimer = manifestController
      ? setTimeout(() => manifestController.abort(), 10000)
      : null;

    try {
      const response = await fetchFn(`${this.manifestUrl}?t=${Date.now()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(manifestController ? { signal: manifestController.signal } : {}),
      });

      if (response.ok) {
        const data = (await response.json()) as RemoteVersionManifest;
        if (data && data.version?.trim()) {
          return data;
        }
      }
    } catch {
      // Falha silenciosa, segue para fallback do GitHub Releases
    } finally {
      if (manifestTimer) clearTimeout(manifestTimer);
    }

    // 2. Fallback para API pública do GitHub Releases
    const ghController =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const ghTimer = ghController ? setTimeout(() => ghController.abort(), 10000) : null;

    try {
      const ghResponse = await fetchFn(this.githubApiUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'Katalogo-App',
        },
        ...(ghController ? { signal: ghController.signal } : {}),
      });

      if (ghResponse.ok) {
        const ghData = (await ghResponse.json()) as GitHubReleaseResponse;
        if (ghData && ghData.tag_name) {
          const apkAsset = ghData.assets?.find(
            (a) =>
              a.name.toLowerCase().endsWith('.apk') ||
              a.browser_download_url.toLowerCase().endsWith('.apk')
          );

          return {
            version: ghData.tag_name.replace(/^v/i, ''),
            releaseName: ghData.name || `Katalogo ${ghData.tag_name}`,
            releaseDate: ghData.published_at,
            downloadUrl: ghData.html_url || GITHUB_RELEASES_LATEST_URL,
            apkUrl: apkAsset ? apkAsset.browser_download_url : undefined,
            changelog: ghData.body || 'Atualização com melhorias e correções no Katalogo.',
            forceUpdate: false,
          };
        }
      }
    } catch {
      // Dispositivo offline ou sem rede
    } finally {
      if (ghTimer) clearTimeout(ghTimer);
    }

    return null;
  }

  /**
   * Executa a checagem completa de atualização.
   * Quando `forceCheck = true`, ignora dispensa recente de 24h.
   */
  public async checkForAppUpdate(forceCheck = false): Promise<UpdateCheckResult | null> {
    const currentVersion = this.getCurrentVersion();
    const manifest = await this.fetchRemoteManifest();

    if (!manifest || !manifest.version?.trim()) {
      return null;
    }

    const latestVersion = manifest.version.trim().replace(/^v/i, '');
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const isMandatory = Boolean(
      manifest.forceUpdate ||
        (manifest.minVersion && compareSemver(manifest.minVersion, currentVersion) > 0)
    );

    const isDismissed =
      !forceCheck && !isMandatory && (await this.isUpdateDismissed(latestVersion));

    try {
      await AsyncStorage.setItem(LAST_UPDATE_CHECK_KEY, Date.now().toString());
    } catch {}

    return {
      hasUpdate,
      currentVersion,
      latestVersion,
      releaseName: manifest.releaseName || `Katalogo v${latestVersion}`,
      releaseDate: manifest.releaseDate || manifest.releasedAt,
      changelog: normalizeChangelog(manifest.changelog ?? manifest.highlights),
      downloadUrl: manifest.downloadUrl?.trim() || GITHUB_RELEASES_LATEST_URL,
      apkUrl: manifest.apkUrl?.trim() || undefined,
      webUrl: manifest.webUrl?.trim() || undefined,
      isMandatory,
      isDismissed,
    };
  }

  /**
   * Sonda leve para verificar se uma URL está acessível (não retorna 404 nem falha de rede).
   */
  public async verifyUrlReachable(url: string, timeoutMs = 3000): Promise<boolean> {
    const trimmed = (url || '').trim();
    if (!trimmed || !trimmed.startsWith('http')) {
      return false;
    }

    const fetchFn = this.getFetch();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const response = await fetchFn(trimmed, {
        method: 'HEAD',
        ...(controller ? { signal: controller.signal } : {}),
      });
      return (
        response.ok ||
        (response.status >= 200 && response.status < 400) ||
        response.status === 405
      );
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async tryOpenUrl(url: string): Promise<boolean> {
    try {
      if (typeof Linking.canOpenURL === 'function') {
        const supported = await Linking.canOpenURL(url);
        if (!supported) return false;
      }
      await Linking.openURL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Abre o link de download/release no navegador com fallback resiliente para a última release publicada.
   */
  public async openDownloadUrl(url?: string): Promise<boolean> {
    const candidateUrl = (url || '').trim();
    let targetUrl = candidateUrl || GITHUB_RELEASES_LATEST_URL;

    if (
      candidateUrl &&
      candidateUrl !== GITHUB_RELEASES_LATEST_URL &&
      candidateUrl !== GITHUB_RELEASES_PAGE_URL
    ) {
      const isReachable = await this.verifyUrlReachable(candidateUrl);
      if (!isReachable) {
        targetUrl = GITHUB_RELEASES_LATEST_URL;
      }
    }

    if (await this.tryOpenUrl(targetUrl)) {
      return true;
    }

    if (targetUrl !== GITHUB_RELEASES_LATEST_URL) {
      if (await this.tryOpenUrl(GITHUB_RELEASES_LATEST_URL)) {
        return true;
      }
    }

    if (targetUrl !== GITHUB_RELEASES_PAGE_URL) {
      return this.tryOpenUrl(GITHUB_RELEASES_PAGE_URL);
    }

    return false;
  }

  /**
   * Tenta abrir o APK direto; em caso de indisponibilidade, faz fallback para a release e depois `releases/latest`.
   */
  public async openResilientApkDownload(
    apkUrl?: string,
    downloadUrl?: string
  ): Promise<boolean> {
    if (apkUrl?.trim()) {
      const isReachable = await this.verifyUrlReachable(apkUrl.trim());
      if (isReachable) {
        return this.openDownloadUrl(apkUrl.trim());
      }
    }

    if (downloadUrl?.trim()) {
      return this.openDownloadUrl(downloadUrl.trim());
    }

    return this.openDownloadUrl(GITHUB_RELEASES_LATEST_URL);
  }

  /**
   * Abre a página da release mais recente publicada no GitHub.
   * Sem URL preferencial, redireciona automaticamente para `/releases/latest`.
   */
  public async openLatestReleasePage(preferredReleaseUrl?: string): Promise<boolean> {
    if (preferredReleaseUrl?.trim()) {
      return this.openDownloadUrl(preferredReleaseUrl.trim());
    }

    if (await this.tryOpenUrl(GITHUB_RELEASES_LATEST_URL)) {
      return true;
    }

    return this.tryOpenUrl(GITHUB_RELEASES_PAGE_URL);
  }
}

export const appUpdateService = new AppUpdateCheckerService();

/**
 * Consulta o `version.json` oficial no GitHub para verificar se há um APK mais novo disponível.
 * Mantida para retrocompatibilidade com chamadas diretas existentes.
 */
export async function checkForAppUpdate(
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<AppUpdateCheckResult> {
  const installed = getInstalledAppInfo();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;

  try {
    const res = await fetchImpl(APP_VERSION_MANIFEST_URL, {
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!res.ok) {
      return {
        ok: false,
        updateAvailable: false,
        currentVersion: installed.version,
        message: `Não foi possível verificar atualizações agora (HTTP ${res.status}).`,
      };
    }

    const remote = (await res.json()) as {
      version?: string;
      apkUrl?: string;
      downloadUrl?: string;
    };

    const latestVersion = remote?.version?.trim();
    if (!latestVersion) {
      return {
        ok: false,
        updateAvailable: false,
        currentVersion: installed.version,
        message: 'Resposta de versão inválida no servidor de releases.',
      };
    }

    const hasUpdate = compareSemver(latestVersion, installed.version) > 0;
    return {
      ok: true,
      updateAvailable: hasUpdate,
      currentVersion: installed.version,
      latestVersion,
      apkUrl: remote.apkUrl,
      downloadUrl: remote.downloadUrl || GITHUB_RELEASES_LATEST_URL,
      message: hasUpdate
        ? `Nova versão v${latestVersion} disponível! Você está usando v${installed.version}.`
        : `Você já está na versão mais recente (v${installed.version}).`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      updateAvailable: false,
      currentVersion: installed.version,
      message: isAbort
        ? 'Tempo esgotado ao verificar atualizações. Tente novamente com internet.'
        : 'Sem conexão para verificar atualizações agora.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
