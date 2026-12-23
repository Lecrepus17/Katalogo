import Module from 'node:module';
import crypto from 'node:crypto';
import { JSDOM } from 'jsdom';

process.env.EXPO_OS = 'web';
(globalThis as unknown as { __DEV__: boolean }).__DEV__ = true;
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:8081/',
  pretendToBeVisual: true,
});
dom.window.ResizeObserver = globalThis.ResizeObserver as any;

const win = dom.window;
const globalsToSet: Array<[string, any]> = [
  ['window', win],
  ['document', win.document],
  ['navigator', win.navigator],
  ['location', win.location],
  ['HTMLElement', win.HTMLElement],
  ['Element', win.Element],
  ['Node', win.Node],
  ['CustomEvent', win.CustomEvent],
  ['Event', win.Event],
  ['MouseEvent', win.MouseEvent],
  ['PointerEvent', win.PointerEvent],
  ['KeyboardEvent', win.KeyboardEvent],
  ['HTMLInputElement', win.HTMLInputElement],
  ['HTMLTextAreaElement', win.HTMLTextAreaElement],
  ['ShadowRoot', win.ShadowRoot],
  ['MutationObserver', win.MutationObserver],
  ['CSSStyleSheet', win.CSSStyleSheet],
  ['sessionStorage', win.sessionStorage],
  ['localStorage', win.localStorage],
];

for (const [key, val] of globalsToSet) {
  if (val !== undefined) {
    try {
      Object.defineProperty(globalThis, key, {
        value: val,
        configurable: true,
        writable: true,
      });
    } catch {
      (globalThis as any)[key] = val;
    }
  }
}

// Armazenamento em memória para AsyncStorage e SecureStore
const asyncStorageMap = new Map<string, string>();
export const mockSecureStoreMap = new Map<string, string>();
export const mockPrintCalls: Array<{ kind: string; html?: string }> = [];
export const mockSpeechCalls: Array<{ kind: string; arg?: any }> = [];

export function getMockSecureStoreSnapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of mockSecureStoreMap.entries()) {
    out[k] = v;
  }
  return out;
}
export const mockFileSystemFiles = new Map<string, string>();
export const mockShareCalls: Array<{ url: string; options?: any }> = [];
export const mockAlertCalls: Array<{ title: string; message?: string }> = [];
export const mockAuthSessionCalls: Array<{ kind: string; config: any }> = [];
export const mockLinkingCalls: Array<{ method: string; url?: string }> = [];
export const mockNavBarStyles: string[] = [];
export const mockHapticCalls: Array<{ method: string; arg: string }> = [];
export const mockKeepAwakeCalls: Array<{ method: string; tag?: string }> = [];
export const mockTextShareCalls: Array<{ title?: string; message?: string }> = [];
export let mockCameraPermissionState = { granted: false, canAskAgain: true };

export function setMockCameraPermission(state: { granted: boolean; canAskAgain?: boolean }) {
  mockCameraPermissionState = {
    granted: state.granted,
    canAskAgain: state.canAskAgain ?? true,
  };
}

export const mockRouter = {
  push: (href: any) => mockRouter.history.push({ action: 'push', href }),
  replace: (href: any) => mockRouter.history.push({ action: 'replace', href }),
  back: () => mockRouter.history.push({ action: 'back' }),
  history: [] as Array<{ action: string; href?: any }>,
  params: {} as Record<string, string>,
  reset: () => {
    mockRouter.history = [];
    mockRouter.params = {};
  },
};

export function setMockPlatform(platform: 'web' | 'android' | 'ios') {
  const RN = require('react-native-web');
  if (RN?.Platform) {
    RN.Platform.OS = platform;
    RN.Platform.select = (obj: any) => obj[platform] ?? obj.default;
  }
}

export function resetAllTestMocks(): void {
  asyncStorageMap.clear();
  mockSecureStoreMap.clear();
  mockPrintCalls.length = 0;
  mockSpeechCalls.length = 0;
  try {
    win.sessionStorage.clear();
    win.localStorage.clear();
  } catch {}
  mockFileSystemFiles.clear();
  mockShareCalls.length = 0;
  mockAlertCalls.length = 0;
  mockAuthSessionCalls.length = 0;
  mockLinkingCalls.length = 0;
  mockNavBarStyles.length = 0;
  mockHapticCalls.length = 0;
  mockKeepAwakeCalls.length = 0;
  mockTextShareCalls.length = 0;
  mockCameraPermissionState = { granted: false, canAskAgain: true };
  mockRouter.reset();
  setMockPlatform('web');
}

// Redireciona 'react-native' -> 'react-native-web'
const mod = Module as unknown as {
  _resolveFilename: (request: string, parent: unknown, isMain: boolean, options: unknown) => string;
};
const originalResolve = mod._resolveFilename;
mod._resolveFilename = function (request: string, parent: unknown, isMain: boolean, options: unknown) {
  if (request === 'react-native') {
    request = 'react-native-web';
  }
  return originalResolve.call(this, request, parent, isMain, options);
};

const tinyJpegB64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id === '@react-native-async-storage/async-storage') {
    const mockAsyncStorage = {
      getItem: async (k: string) => (asyncStorageMap.has(k) ? asyncStorageMap.get(k)! : null),
      setItem: async (k: string, v: string) => {
        asyncStorageMap.set(k, String(v));
      },
      removeItem: async (k: string) => {
        asyncStorageMap.delete(k);
      },
      multiRemove: async (keys: string[]) => {
        for (const k of keys) asyncStorageMap.delete(k);
      },
      clear: async () => {
        asyncStorageMap.clear();
      },
    };
    return { __esModule: true, default: mockAsyncStorage, ...mockAsyncStorage };
  }

  if (id === 'expo-crypto') {
    return {
      randomUUID: () => crypto.randomUUID(),
      digestStringAsync: async (_alg: string, str: string) =>
        crypto.createHash('sha256').update(str).digest('hex'),
      CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    };
  }

  if (id === 'expo-secure-store') {
    return {
      isAvailableAsync: async () => true,
      getItemAsync: async (k: string) => mockSecureStoreMap.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => {
        mockSecureStoreMap.set(k, String(v));
      },
      deleteItemAsync: async (k: string) => {
        mockSecureStoreMap.delete(k);
      },
    };
  }

  if (id === 'expo-print') {
    return {
      printToFileAsync: async ({ html }: { html: string }) => {
        mockPrintCalls.push({ kind: 'printToFile', html });
        return { uri: 'file:///mock-cache/katalogo_catalog.pdf' };
      },
      printAsync: async ({ html }: { html: string }) => {
        mockPrintCalls.push({ kind: 'print', html });
      },
    };
  }

  if (id === 'expo-speech-recognition') {
    const listeners = new Map<string, Array<(ev: any) => void>>();
    const emit = (ev: string, payload: any) => {
      for (const cb of listeners.get(ev) || []) cb(payload);
    };
    return {
      ExpoSpeechRecognitionModule: {
        requestPermissionsAsync: async () => {
          mockSpeechCalls.push({ kind: 'permission' });
          return { granted: true };
        },
        addListener: (event: string, cb: (ev: any) => void) => {
          const arr = listeners.get(event) || [];
          arr.push(cb);
          listeners.set(event, arr);
          return {
            remove: () => {
              const cur = listeners.get(event) || [];
              listeners.set(
                event,
                cur.filter((fn) => fn !== cb)
              );
            },
          };
        },
        start: (opts: any) => {
          mockSpeechCalls.push({ kind: 'start', arg: opts });
          emit('start', {});
          emit('result', {
            isFinal: true,
            results: [{ transcript: 'Monster Ultra Rosa quatrocentos e setenta e três mililitros' }],
          });
          emit('end', {});
        },
        stop: () => {
          mockSpeechCalls.push({ kind: 'stop' });
          emit('end', {});
        },
      },
    };
  }

  if (id === 'expo-file-system' || id === 'expo-file-system/legacy') {
    return {
      cacheDirectory: 'file:///mock-cache/',
      documentDirectory: 'file:///mock-documents/',
      EncodingType: { Base64: 'base64', UTF8: 'utf8' },
      makeDirectoryAsync: async () => {},
      getInfoAsync: async (uri: string) => ({
        exists: mockFileSystemFiles.has(uri),
        isDirectory: uri.endsWith('/'),
        size: mockFileSystemFiles.get(uri)?.length || 0,
      }),
      copyAsync: async ({ from, to }: { from: string; to: string }) => {
        mockFileSystemFiles.set(to, mockFileSystemFiles.get(from) ?? tinyJpegB64);
      },
      writeAsStringAsync: async (uri: string, content: string) => {
        mockFileSystemFiles.set(uri, content);
      },
      readAsStringAsync: async (uri: string) => mockFileSystemFiles.get(uri) || '',
      readDirectoryAsync: async (dirUri: string) => {
        const prefix = dirUri.endsWith('/') ? dirUri : `${dirUri}/`;
        const names: string[] = [];
        for (const key of mockFileSystemFiles.keys()) {
          if (key.startsWith(prefix)) {
            const rest = key.slice(prefix.length);
            if (rest && !rest.includes('/')) names.push(rest);
          }
        }
        return names;
      },
      deleteAsync: async (uri: string) => {
        mockFileSystemFiles.delete(uri);
      },
    };
  }

  if (id === 'expo-image-manipulator') {
    return {
      SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
      manipulateAsync: async (
        uri: string,
        actions: Array<{ resize?: { width?: number; height?: number } }>
      ) => {
        const size = actions?.[0]?.resize?.width || actions?.[0]?.resize?.height || 1024;
        const b64 = Buffer.from(`${uri}:${size}`).toString('base64');
        return {
          uri: `file:///mock-cache/${size}_${b64.slice(0, 8)}.jpg`,
          width: actions?.[0]?.resize?.width || size,
          height: actions?.[0]?.resize?.height || size,
          base64: b64,
        };
      },
    };
  }

  if (id === 'expo-image-picker') {
    return {
      requestCameraPermissionsAsync: async () => ({ granted: true }),
      requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
      launchCameraAsync: async () => ({ canceled: true, assets: null }),
      launchImageLibraryAsync: async () => ({ canceled: true, assets: null }),
    };
  }

  if (id === 'expo-constants') {
    const mockConstants = {
      expoConfig: {
        name: 'Katalogo',
        version: '0.3.0',
        android: {
          package: 'com.katalogo.app',
          versionCode: 3,
        },
      },
    };
    return { __esModule: true, default: mockConstants, ...mockConstants };
  }

  if (id === 'expo-linking') {
    return {
      openSettings: async () => {
        mockLinkingCalls.push({ method: 'openSettings' });
      },
      openURL: async (url: string) => {
        mockLinkingCalls.push({ method: 'openURL', url });
      },
      createURL: (p: string) => `com.katalogo.app://${p}`,
    };
  }

  if (id === 'expo-haptics') {
    return {
      ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
      NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
      impactAsync: async (style: string) => {
        mockHapticCalls.push({ method: 'impact', arg: style });
      },
      notificationAsync: async (kind: string) => {
        mockHapticCalls.push({ method: 'notification', arg: kind });
      },
    };
  }

  if (id === 'expo-keep-awake') {
    return {
      activateKeepAwakeAsync: async (tag?: string) => {
        mockKeepAwakeCalls.push({ method: 'activate', tag });
      },
      deactivateKeepAwake: async (tag?: string) => {
        mockKeepAwakeCalls.push({ method: 'deactivate', tag });
      },
    };
  }

  if (id === 'expo-navigation-bar') {
    const setStyle = (style: string) => {
      mockNavBarStyles.push(style);
    };
    return {
      __esModule: true,
      NavigationBar: Object.assign(() => null, { setStyle, setHidden: () => {} }),
      setStyle,
    };
  }

  if (id === 'expo-camera') {
    const React = require('react');
    return {
      CameraView: (props: any) =>
        React.createElement('div', {
          'data-testid': 'mock-camera-view',
          'data-torch': String(Boolean(props.enableTorch)),
          style: { width: '100%', height: '100%' },
        }),
      useCameraPermissions: () => [
        mockCameraPermissionState,
        async () => ({ granted: true, canAskAgain: true }),
      ],
    };
  }

  if (id === 'expo-document-picker') {
    return {
      getDocumentAsync: async () => ({ canceled: true, assets: null }),
    };
  }

  if (id === 'expo-sharing') {
    return {
      isAvailableAsync: async () => true,
      shareAsync: async (url: string, options?: any) => {
        mockShareCalls.push({ url, options });
      },
    };
  }

  if (id === 'expo-web-browser') {
    return {
      maybeCompleteAuthSession: () => ({ type: 'failed' }),
    };
  }

  if (id === 'expo-auth-session') {
    class MockAuthRequest {
      clientId: string;
      responseType: string;
      extraParams: Record<string, string>;
      codeVerifier = 'mock_verifier';
      constructor(cfg: {
        clientId: string;
        responseType?: string;
        extraParams?: Record<string, string>;
      }) {
        this.clientId = cfg.clientId;
        this.responseType = cfg.responseType || 'token';
        this.extraParams = cfg.extraParams || {};
        mockAuthSessionCalls.push({ kind: 'auth_request', config: cfg });
      }
      async promptAsync() {
        if (this.responseType === 'code') {
          return {
            type: 'success',
            params: { code: 'mock_auth_code_offline' },
          };
        }
        return {
          type: 'success',
          authentication: { accessToken: 'mock_google_oauth_token_123', expiresIn: 3600 },
          params: { access_token: 'mock_google_oauth_token_123', expires_in: '3600' },
        };
      }
    }
    return {
      AuthRequest: MockAuthRequest,
      ResponseType: { Token: 'token', Code: 'code' },
      makeRedirectUri: ({
        scheme,
        path: p,
        native,
      }: { scheme?: string; path?: string; native?: string } = {}) => {
        const RN = require('react-native-web');
        if (native && RN?.Platform?.OS && RN.Platform.OS !== 'web') {
          return native;
        }
        return `${scheme || 'com.katalogo.app'}://${p || 'oauthredirect'}`;
      },
      exchangeCodeAsync: async (cfg: any) => {
        mockAuthSessionCalls.push({ kind: 'exchange_code', config: cfg });
        return {
          accessToken: 'mock_google_pkce_token_456',
          refreshToken: 'mock_google_refresh_token_permanent',
          expiresIn: 3600,
        };
      },
      refreshAsync: async (cfg: any) => {
        mockAuthSessionCalls.push({ kind: 'refresh_token', config: cfg });
        return {
          accessToken: 'mock_google_refreshed_token_789',
          expiresIn: 3600,
        };
      },
    };
  }

  if (id === 'react-native-view-shot') {
    const captureRef = async () => 'file:///mock-cache/card.png';
    return { __esModule: true, default: { captureRef }, captureRef };
  }

  if (id === 'expo-router') {
    return {
      useRouter: () => mockRouter,
      useNavigation: () => ({
        addListener: () => () => {},
        dispatch: () => {},
      }),
      useLocalSearchParams: () => mockRouter.params,
      usePathname: () => '/',
      Link: ({ children }: any) => children,
      ThemeProvider: ({ children }: any) => children,
      DarkTheme: { dark: true, colors: {} },
      DefaultTheme: { dark: false, colors: {} },
      Stack: Object.assign(({ children }: any) => children, { Screen: () => null }),
      Tabs: Object.assign(({ children }: any) => children, { Screen: () => null }),
    };
  }

  if (id === 'react-native-safe-area-context') {
    const React = require('react');
    const { View } = require('react-native-web');
    return {
      useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
      SafeAreaProvider: ({ children }: any) => children,
      SafeAreaView: ({ children, ...props }: any) => React.createElement(View, props, children),
    };
  }

  if (id === '@expo/vector-icons' || id.startsWith('@expo/vector-icons/')) {
    const React = require('react');
    const IconStub = (props: any) =>
      React.createElement('span', { 'data-icon': props.name }, props.children);
    return { Ionicons: IconStub };
  }

  if (/\.(png|jpe?g|webp|gif)$/i.test(id)) {
    return { uri: id };
  }

  // eslint-disable-next-line prefer-rest-params
  return originalRequire.apply(this, arguments as unknown as [id: string]);
};

try {
  const RN = require('react-native-web');
  if (RN) {
    if (!RN.Alert) RN.Alert = {};
    RN.Alert.alert = (title: string, message?: string) => {
      mockAlertCalls.push({ title, message });
    };
    if (!RN.Share) RN.Share = {};
    RN.Share.share = async (content: { title?: string; message?: string }) => {
      mockTextShareCalls.push(content);
      return { action: 'sharedAction' };
    };
    if (!RN.Linking) RN.Linking = {};
    RN.Linking.canOpenURL = async () => true;
    RN.Linking.openURL = async (url: string) => {
      mockLinkingCalls.push({ method: 'openURL', url });
    };
    RN.Linking.openSettings = async () => {
      mockLinkingCalls.push({ method: 'openSettings' });
    };
  }
} catch {}
