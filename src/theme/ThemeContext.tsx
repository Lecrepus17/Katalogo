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
import {
  buildVisualTokensForTheme,
  DEFAULT_VISUAL_STYLE_ID,
  getAvailableVisualStyles,
  normalizeVisualStyleId,
  resolveStyledThemeColors,
  resolveVisualStyleTokens,
  VISUAL_STYLE_ORDER,
  VisualStyleDefinition,
  VisualStyleId,
  VisualStyleTokens,
} from './visualStyles';

export const THEME_STORAGE_KEY = '@katalogo:theme_mode_v1';
export const THEME_PRESET_STORAGE_KEY = '@katalogo:theme_preset_v1';
export const VISUAL_STYLE_STORAGE_KEY = '@katalogo:visual_style_v1';

export interface ThemeContextValue {
  theme: KatalogoTheme;
  themeMode: ThemeMode;
  themePresetId: ThemePresetId;
  themePreset: ThemePresetDefinition;
  availablePresets: readonly ThemePresetDefinition[];
  visualStyleId: VisualStyleId;
  visualStyle: VisualStyleTokens;
  availableVisualStyles: VisualStyleDefinition[];
  colors: ThemeColors;
  tokens: ThemeVisualTokens;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleThemeMode: () => Promise<void>;
  setThemePreset: (presetId: ThemePresetId) => Promise<void>;
  cycleThemePreset: () => Promise<void>;
  setVisualStyleId: (styleId: VisualStyleId) => Promise<void>;
  cycleVisualStyle: () => Promise<void>;
}

const DEFAULT_PRESET = getThemePreset(DEFAULT_THEME_PRESET_ID);
const DEFAULT_VISUAL_STYLE = resolveVisualStyleTokens(
  DARK_VITRINE_THEME,
  DARK_VITRINE_THEME.colors,
  DEFAULT_VISUAL_STYLE_ID
);
const DEFAULT_AVAILABLE_VISUAL_STYLES = getAvailableVisualStyles();

const ThemeContext = createContext<ThemeContextValue>({
  theme: DARK_VITRINE_THEME,
  themeMode: 'dark',
  themePresetId: DEFAULT_THEME_PRESET_ID,
  themePreset: DEFAULT_PRESET,
  availablePresets: THEME_PRESETS,
  visualStyleId: DEFAULT_VISUAL_STYLE_ID,
  visualStyle: DEFAULT_VISUAL_STYLE,
  availableVisualStyles: DEFAULT_AVAILABLE_VISUAL_STYLES,
  colors: DARK_VITRINE_THEME.colors,
  tokens: buildVisualTokensForTheme(DARK_VITRINE_THEME.tokens, DEFAULT_VISUAL_STYLE),
  isDark: true,
  setThemeMode: async () => {},
  toggleThemeMode: async () => {},
  setThemePreset: async () => {},
  cycleThemePreset: async () => {},
  setVisualStyleId: async () => {},
  cycleVisualStyle: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('dark');
  const [themePresetId, setThemePresetIdState] = useState<ThemePresetId>(DEFAULT_THEME_PRESET_ID);
  const [visualStyleId, setVisualStyleIdState] = useState<VisualStyleId>(DEFAULT_VISUAL_STYLE_ID);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      AsyncStorage.getItem(THEME_STORAGE_KEY),
      AsyncStorage.getItem(THEME_PRESET_STORAGE_KEY),
      AsyncStorage.getItem(VISUAL_STYLE_STORAGE_KEY),
    ])
      .then(([savedMode, savedPreset, savedStyle]) => {
        if (!mounted) return;
        if (savedMode === 'light' || savedMode === 'dark') {
          setThemeModeState(savedMode);
        }
        if (savedPreset && THEME_PRESET_MAP[savedPreset]) {
          setThemePresetIdState(savedPreset);
        }
        if (savedStyle) {
          setVisualStyleIdState(normalizeVisualStyleId(savedStyle));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const themePreset = useMemo(() => getThemePreset(themePresetId), [themePresetId]);
  const rawTheme = useMemo(
    () => resolveKatalogoTheme(themePresetId, themeMode),
    [themePresetId, themeMode]
  );

  const styledColors = useMemo(
    () => resolveStyledThemeColors(rawTheme, visualStyleId),
    [rawTheme, visualStyleId]
  );

  const visualStyle = useMemo(
    () => resolveVisualStyleTokens(rawTheme, styledColors, visualStyleId),
    [rawTheme, styledColors, visualStyleId]
  );

  const mergedTokens = useMemo(
    () => buildVisualTokensForTheme(rawTheme.tokens, visualStyle),
    [rawTheme.tokens, visualStyle]
  );

  const theme = useMemo<KatalogoTheme>(
    () => ({
      ...rawTheme,
      colors: styledColors,
      tokens: mergedTokens,
    }),
    [rawTheme, styledColors, mergedTokens]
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

  const setVisualStyleId = useCallback(async (styleId: VisualStyleId) => {
    const normalized = normalizeVisualStyleId(styleId);
    setVisualStyleIdState(normalized);
    try {
      await AsyncStorage.setItem(VISUAL_STYLE_STORAGE_KEY, normalized);
    } catch {}
  }, []);

  const cycleVisualStyle = useCallback(async () => {
    const currentIndex = VISUAL_STYLE_ORDER.indexOf(visualStyleId);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % VISUAL_STYLE_ORDER.length : 0;
    await setVisualStyleId(VISUAL_STYLE_ORDER[nextIndex]);
  }, [visualStyleId, setVisualStyleId]);

  const availableVisualStyles = useMemo(() => getAvailableVisualStyles(), []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themeMode,
      themePresetId: themePreset.id,
      themePreset,
      availablePresets: THEME_PRESETS,
      visualStyleId: visualStyle.id,
      visualStyle,
      availableVisualStyles,
      colors: theme.colors,
      tokens: theme.tokens,
      isDark: theme.isDark,
      setThemeMode,
      toggleThemeMode,
      setThemePreset,
      cycleThemePreset,
      setVisualStyleId,
      cycleVisualStyle,
    }),
    [
      theme,
      themeMode,
      themePreset,
      visualStyle,
      availableVisualStyles,
      setThemeMode,
      toggleThemeMode,
      setThemePreset,
      cycleThemePreset,
      setVisualStyleId,
      cycleVisualStyle,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

// Cache global de estilos por chave composta `${presetId}:${mode}:${visualStyleId}`
const stylesCache = new Map<string, WeakMap<Function, unknown>>();

/**
 * Hook para criar e memoizar estilos reativos ao tema, modo e estilo gráfico ativo.
 */
export function useThemedStyles<T extends Record<string, any>>(
  styleFactory: (colors: ThemeColors, isDark: boolean, visualStyle: VisualStyleTokens) => T
): T {
  const { colors, isDark, themePresetId, themeMode, visualStyleId, visualStyle } = useTheme();
  const cacheKey = `${themePresetId}:${themeMode}:${visualStyleId}`;

  return useMemo(() => {
    let bucket = stylesCache.get(cacheKey);
    if (!bucket) {
      bucket = new WeakMap();
      stylesCache.set(cacheKey, bucket);
    }
    let cached = bucket.get(styleFactory);
    if (!cached) {
      cached = styleFactory(colors, isDark, visualStyle);
      bucket.set(styleFactory, cached);
    }
    return cached as T;
  }, [colors, isDark, visualStyle, cacheKey, styleFactory]);
}
