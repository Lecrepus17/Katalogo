export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
}

export interface ThemeVisualTokens {
  cardRadius: number;
  boxRadius: number;
  buttonRadius: number;
  chipRadius: number;
  inputRadius: number;
  borderWidth: number;
}

export interface ThemePaletteInput {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  accent: string;
  primarySoft?: string;
  accentSoft?: string;
  success?: string;
  successSoft?: string;
  warning?: string;
  warningSoft?: string;
  danger?: string;
  dangerSoft?: string;
  info?: string;
  infoSoft?: string;
}

export interface ThemePresetInput {
  id: string;
  name: string;
  shortLabel?: string;
  description: string;
  icon: string;
  tokens?: Partial<ThemeVisualTokens>;
  modeNames?: Partial<Record<ThemeMode, string>>;
  modeDescriptions?: Partial<Record<ThemeMode, string>>;
  modes: {
    dark: ThemePaletteInput;
    light: ThemePaletteInput;
  };
}

export interface KatalogoTheme {
  id: ThemeMode;
  presetId: string;
  presetName: string;
  mode: ThemeMode;
  name: string;
  description: string;
  isDark: boolean;
  statusBarStyle: 'light' | 'dark';
  colors: ThemeColors;
  tokens: ThemeVisualTokens;
}

export interface ThemePresetDefinition {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  icon: string;
  tokens: ThemeVisualTokens;
  modes: Record<ThemeMode, KatalogoTheme>;
}
