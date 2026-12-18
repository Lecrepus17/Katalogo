import {
  KatalogoTheme,
  ThemeColors,
  ThemeMode,
  ThemePaletteInput,
  ThemePresetDefinition,
  ThemePresetInput,
  ThemeVisualTokens,
} from './types';

export const DEFAULT_THEME_TOKENS: ThemeVisualTokens = {
  cardRadius: 14,
  boxRadius: 14,
  buttonRadius: 10,
  chipRadius: 999,
  inputRadius: 10,
  borderWidth: 1,
};

const DEFAULT_SEMANTIC_COLORS: Record<
  ThemeMode,
  { success: string; warning: string; danger: string; info: string; softAlpha: number }
> = {
  dark: {
    success: '#22C55E',
    warning: '#F59E0B',
    danger: '#EF4444',
    info: '#38BDF8',
    softAlpha: 0.16,
  },
  light: {
    success: '#16A34A',
    warning: '#D97706',
    danger: '#DC2626',
    info: '#0284C7',
    softAlpha: 0.12,
  },
};

/**
 * Converte uma cor hexadecimal (#RGB ou #RRGGBB) para string rgba() compatível com Hermes e Web.
 */
export function hexToRgba(color: string, alpha: number): string {
  const trimmed = color.trim();
  if (/^rgba?\(/i.test(trimmed)) {
    return trimmed;
  }

  const normalized = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  let hex = normalized;
  if (/^[0-9a-fA-F]{3}$/.test(normalized)) {
    hex = normalized
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }

  if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
    return color;
  }

  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
}

function resolvePalette(mode: ThemeMode, palette: ThemePaletteInput): ThemeColors {
  const semanticDefaults = DEFAULT_SEMANTIC_COLORS[mode];
  const alpha = semanticDefaults.softAlpha;

  const success = palette.success || semanticDefaults.success;
  const warning = palette.warning || semanticDefaults.warning;
  const danger = palette.danger || semanticDefaults.danger;
  const info = palette.info || semanticDefaults.info;

  return {
    background: palette.background,
    surface: palette.surface,
    surfaceElevated: palette.surfaceElevated,
    surfaceMuted: palette.surfaceMuted,
    border: palette.border,
    text: palette.text,
    textSecondary: palette.textSecondary,
    textMuted: palette.textMuted,
    primary: palette.primary,
    primaryText: palette.primaryText,
    primarySoft: palette.primarySoft || hexToRgba(palette.primary, alpha),
    accent: palette.accent,
    accentSoft: palette.accentSoft || hexToRgba(palette.accent, alpha),
    success,
    successSoft: palette.successSoft || hexToRgba(success, alpha),
    warning,
    warningSoft: palette.warningSoft || hexToRgba(warning, alpha),
    danger,
    dangerSoft: palette.dangerSoft || hexToRgba(danger, alpha),
    info,
    infoSoft: palette.infoSoft || hexToRgba(info, alpha),
  };
}

function buildModeTheme(
  input: ThemePresetInput,
  mode: ThemeMode,
  tokens: ThemeVisualTokens
): KatalogoTheme {
  const palette = input.modes[mode];
  const isDark = mode === 'dark';

  return {
    id: mode,
    presetId: input.id,
    presetName: input.name,
    mode,
    name: input.modeNames?.[mode] ?? `${input.name} (${isDark ? 'Escuro' : 'Claro'})`,
    description: input.modeDescriptions?.[mode] ?? input.description,
    isDark,
    statusBarStyle: isDark ? 'light' : 'dark',
    colors: resolvePalette(mode, palette),
    tokens,
  };
}

/**
 * Factory para criar um visual completo do Katalogo garantindo modo claro e escuro.
 */
export function defineThemePreset(input: ThemePresetInput): ThemePresetDefinition {
  if (!input?.id || !input.id.trim()) {
    throw new Error('defineThemePreset: o campo "id" é obrigatório.');
  }
  if (!input?.name || !input.name.trim()) {
    throw new Error(`defineThemePreset("${input.id}"): o campo "name" é obrigatório.`);
  }
  if (!input.modes?.dark || !input.modes?.light) {
    throw new Error(
      `defineThemePreset("${input.id}"): todo visual deve definir obrigatoriamente "modes.dark" e "modes.light".`
    );
  }

  const tokens: ThemeVisualTokens = {
    ...DEFAULT_THEME_TOKENS,
    ...input.tokens,
  };

  return {
    id: input.id.trim(),
    name: input.name.trim(),
    shortLabel: (input.shortLabel || input.name).trim(),
    description: input.description.trim(),
    icon: input.icon.trim() || 'color-palette-outline',
    tokens,
    modes: {
      dark: buildModeTheme(input, 'dark', tokens),
      light: buildModeTheme(input, 'light', tokens),
    },
  };
}
