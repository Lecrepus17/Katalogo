import { resolveKatalogoTheme, vitrineEmeraldPreset } from './presets';
import { KatalogoTheme, ThemeMode } from './types';

export * from './types';
export * from './createThemePreset';
export * from './presets';

export const DARK_VITRINE_THEME: KatalogoTheme = vitrineEmeraldPreset.modes.dark;
export const LIGHT_MARKET_THEME: KatalogoTheme = vitrineEmeraldPreset.modes.light;

export function getKatalogoTheme(
  mode: ThemeMode | string | null | undefined,
  presetId?: string | null
): KatalogoTheme {
  return resolveKatalogoTheme(presetId, mode);
}
