import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as NavigationBar from 'expo-navigation-bar';
import { Platform } from 'react-native';
import {
  DEFAULT_THEME_PRESET_ID,
  getThemePreset,
  resolveKatalogoTheme,
  THEME_PRESET_MAP,
  THEME_PRESETS,
  ThemePresetId,
} from './presets';
import { DARK_VITRINE_THEME } from './themes';
import {
  KatalogoTheme,
  ThemeColors,
  ThemeMode,
  ThemePresetDefinition,
  ThemeVisualTokens,
} from './types';

export const THEME_STORAGE_KEY = '@katalogo:theme_mode_v1';
export const THEME_PRESET_STORAGE_KEY = '@katalogo:theme_preset_v1';

export interface ThemeContextValue {
  theme: KatalogoTheme;
  themeMode: ThemeMode;
  themePresetId: ThemePresetId;
  themePreset: ThemePresetDefinition;
  availablePresets: readonly ThemePresetDefinition[];
  colors: ThemeColors;
  tokens: ThemeVisualTokens;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleThemeMode: () => Promise<void>;
  setThemePreset: (presetId: ThemePresetId) => Promise<void>;
  cycleThemePreset: () => Promise<void>;
}

const DEFAULT_PRESET = getThemePreset(DEFAULT_THEME_PRESET_ID);

const ThemeContext = createContext<ThemeContextValue>({
  theme: DARK_VITRINE_THEME,
  themeMode: 'dark',
  themePresetId: DEFAULT_THEME_PRESET_ID,
  themePreset: DEFAULT_PRESET,
  availablePresets: THEME_PRESETS,
  colors: DARK_VITRINE_THEME.colors,
  tokens: DARK_VITRINE_THEME.tokens,
  isDark: true,
  setThemeMode: async () => {},
  toggleThemeMode: async () => {},
  setThemePreset: async () => {},
  cycleThemePreset: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('dark');
  const [themePresetId, setThemePresetIdState] = useState<ThemePresetId>(DEFAULT_THEME_PRESET_ID);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      AsyncStorage.getItem(THEME_STORAGE_KEY),
      AsyncStorage.getItem(THEME_PRESET_STORAGE_KEY),
    ])
      .then(([savedMode, savedPreset]) => {
        if (!mounted) return;
        if (savedMode === 'light' || savedMode === 'dark') {
          setThemeModeState(savedMode);
        }
        if (savedPreset && THEME_PRESET_MAP[savedPreset]) {
          setThemePresetIdState(savedPreset);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const themePreset = useMemo(() => getThemePreset(themePresetId), [themePresetId]);
  const theme = useMemo(
    () => resolveKatalogoTheme(themePresetId, themeMode),
    [themePresetId, themeMode]
  );

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    try {
      NavigationBar.setStyle(theme.isDark ? 'light' : 'dark');
    } catch {}
  }, [theme.isDark]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    try {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', theme.colors.background);
      }
      if (document.documentElement?.style) {
        document.documentElement.style.colorScheme = theme.isDark ? 'dark' : 'light';
        document.documentElement.style.backgroundColor = theme.colors.background;
      }
      if (document.body?.style) {
        document.body.style.backgroundColor = theme.colors.background;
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

  const setThemePreset = useCallback(async (presetId: ThemePresetId) => {
    const resolved = getThemePreset(presetId).id;
    setThemePresetIdState(resolved);
    try {
      await AsyncStorage.setItem(THEME_PRESET_STORAGE_KEY, resolved);
    } catch {}
  }, []);

  const cycleThemePreset = useCallback(async () => {
    const currentIndex = THEME_PRESETS.findIndex((p) => p.id === themePreset.id);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % THEME_PRESETS.length : 0;
    await setThemePreset(THEME_PRESETS[nextIndex].id);
  }, [themePreset.id, setThemePreset]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themeMode,
      themePresetId: themePreset.id,
      themePreset,
      availablePresets: THEME_PRESETS,
      colors: theme.colors,
      tokens: theme.tokens,
      isDark: theme.isDark,
      setThemeMode,
      toggleThemeMode,
      setThemePreset,
      cycleThemePreset,
    }),
    [
      theme,
      themeMode,
      themePreset,
      setThemeMode,
      toggleThemeMode,
      setThemePreset,
      cycleThemePreset,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
