import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  DARK_VITRINE_THEME,
  getKatalogoTheme,
  KatalogoTheme,
  ThemeColors,
  ThemeMode,
} from './themes';

const THEME_STORAGE_KEY = '@katalogo:theme_mode_v1';

export interface ThemeContextValue {
  theme: KatalogoTheme;
  themeMode: ThemeMode;
  colors: ThemeColors;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleThemeMode: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: DARK_VITRINE_THEME,
  themeMode: 'dark',
  colors: DARK_VITRINE_THEME.colors,
  isDark: true,
  setThemeMode: async () => {},
  toggleThemeMode: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('dark');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (mounted && (saved === 'light' || saved === 'dark')) {
          setThemeModeState(saved);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const theme = useMemo(() => getKatalogoTheme(themeMode), [themeMode]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    try {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', theme.colors.background);
      }
      if (document.documentElement?.style) {
        document.documentElement.style.colorScheme = theme.isDark ? 'dark' : 'light';
      }
    } catch {}
  }, [theme]);

  const setThemeMode = useCallback(async (mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {}
  }, []);

  const toggleThemeMode = useCallback(async () => {
    await setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  }, [themeMode, setThemeMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themeMode,
      colors: theme.colors,
      isDark: theme.isDark,
      setThemeMode,
      toggleThemeMode,
    }),
    [theme, themeMode, setThemeMode, toggleThemeMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
