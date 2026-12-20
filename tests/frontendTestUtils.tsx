import './setup';
import React, { act } from 'react';
// @ts-ignore
import { createRoot, Root } from 'react-dom/client';
import { AppProvider } from '../src/context/AppContext';
import { ThemeProvider } from '../src/theme';
import { offlineRepository } from '../src/repositories/OfflineCollectionRepository';
import { resetAllTestMocks, setMockPlatform } from './setup';

export interface RenderResult {
  container: HTMLDivElement;
  getByText: (text: string | RegExp) => HTMLElement;
  queryByText: (text: string | RegExp) => HTMLElement | null;
  getByTestId: (testId: string) => HTMLElement;
  queryByTestId: (testId: string) => HTMLElement | null;
  getByPlaceholder: (placeholder: string | RegExp) => HTMLInputElement;
  firePress: (el: HTMLElement) => Promise<void>;
  fireChangeText: (el: HTMLElement, text: string) => Promise<void>;
}

const activeRoots = new Set<{ root: Root; container: HTMLDivElement }>();

export async function cleanup(): Promise<void> {
  for (const { root, container } of activeRoots) {
    try {
      await act(async () => {
        root.unmount();
      });
      container.parentNode?.removeChild(container);
    } catch {}
  }
  activeRoots.clear();
  if (typeof document !== 'undefined' && document.body) {
    document.body.innerHTML = '';
  }
  offlineRepository.resetMemoryCache();
  resetAllTestMocks();
}

export async function renderWithProviders(
  ui: React.ReactElement,
  options?: { platform?: 'web' | 'android' | 'ios' }
): Promise<RenderResult> {
  setMockPlatform(options?.platform || 'web');

  const container = document.createElement('div');
  document.body.appendChild(container);

  const root = createRoot(container);
  activeRoots.add({ root, container });

  await act(async () => {
    root.render(
      <ThemeProvider>
        <AppProvider>{ui}</AppProvider>
      </ThemeProvider>
    );
    await new Promise((r) => setTimeout(r, 30));
  });

  const queryByText = (text: string | RegExp): HTMLElement | null => {
    const searchRoot = (typeof document !== 'undefined' && document.body) || container;
    const all = searchRoot.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      const node = all[i] as HTMLElement;
      const content = node.textContent ?? '';
      if (node.children.length === 0) {
        if (typeof text === 'string' && content.includes(text)) return node;
        if (text instanceof RegExp && text.test(content)) return node;
      }
    }
    return null;
  };

  const getByText = (text: string | RegExp): HTMLElement => {
    const el = queryByText(text);
    if (!el) {
      throw new Error(
        `Texto "${String(text)}" não encontrado. Conteúdo disponível: ${container.textContent?.slice(
          0,
          400
        )}`
      );
    }
    return el;
  };

  const queryByTestId = (testId: string): HTMLElement | null => {
    const inContainer = container.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
    if (inContainer) return inContainer;
    if (typeof document !== 'undefined' && document.body) {
      return document.body.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
    }
    return null;
  };

  const getByTestId = (testId: string): HTMLElement => {
    const el = queryByTestId(testId);
    if (!el) {
      throw new Error(`testID "${testId}" não encontrado no DOM.`);
    }
    return el;
  };

  const getByPlaceholder = (placeholder: string | RegExp): HTMLInputElement => {
    const inputs = container.querySelectorAll('input, textarea');
    for (let i = 0; i < inputs.length; i++) {
      const inp = inputs[i] as HTMLInputElement;
      const ph = inp.getAttribute('placeholder') || '';
      if (typeof placeholder === 'string' && ph.includes(placeholder)) return inp;
      if (placeholder instanceof RegExp && placeholder.test(ph)) return inp;
    }
    throw new Error(`Input com placeholder "${String(placeholder)}" não encontrado.`);
  };

  const firePress = async (el: HTMLElement) => {
    await act(async () => {
      el.click();
      await new Promise((r) => setTimeout(r, 20));
    });
  };

  const fireChangeText = async (el: HTMLElement, text: string) => {
    const input = el as HTMLInputElement;
    await act(async () => {
      const proto =
        input.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      descriptor?.set?.call(input, text);
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
  };

  return {
    container,
    getByText,
    queryByText,
    getByTestId,
    queryByTestId,
    getByPlaceholder,
    firePress,
    fireChangeText,
  };
}
