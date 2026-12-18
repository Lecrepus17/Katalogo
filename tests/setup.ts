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
const mockFileSystemFiles = new Map<string, string>();
export const mockShareCalls: Array<{ url: string; options?: any }> = [];
export const mockAlertCalls: Array<{ title: string; message?: string }> = [];
export const mockAuthSessionCalls: Array<{ kind: string; config: any }> = [];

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
  mockFileSystemFiles.clear();
  mockShareCalls.length = 0;
  mockAlertCalls.length = 0;
  mockAuthSessionCalls.length = 0;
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
      getItemAsync: async (k: string) => mockSecureStoreMap.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => {
        mockSecureStoreMap.set(k, String(v));
      },
      deleteItemAsync: async (k: string) => {
        mockSecureStoreMap.delete(k);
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
      deleteAsync: async (uri: string) => {
        mockFileSystemFiles.delete(uri);
      },
    };
  }

  if (id === 'expo-image-manipulator') {
    return {
      SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
      manipulateAsync: async (uri: string, actions: Array<{ resize?: { width?: number } }>) => {
        const width = actions?.[0]?.resize?.width || 320;
        const b64 = Buffer.from(`${uri}:${width}`).toString('base64');
        return {
          uri: `file:///mock-cache/${width}_${b64.slice(0, 8)}.jpg`,
          width,
          height: width,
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

  if (id === 'expo-camera') {
    const React = require('react');
    const { View } = require('react-native-web');
    return {
      CameraView: (props: any) => React.createElement(View, { testID: 'mock-camera-view', ...props }),
      useCameraPermissions: () => [{ granted: false }, async () => ({ granted: true })],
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
      makeRedirectUri: ({ scheme, path: p }: { scheme?: string; path?: string } = {}) =>
        `${scheme || 'com.katalogo.app'}://${p || 'oauthredirect'}`,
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
      useLocalSearchParams: () => mockRouter.params,
      usePathname: () => '/',
      Link: ({ children }: any) => children,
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
  }
} catch {}
