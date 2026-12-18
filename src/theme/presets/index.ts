import { KatalogoTheme, ThemeMode, ThemePresetDefinition } from '../types';
import { berryVelvetPreset } from './berryVelvet';
import { cyberNeonPreset } from './cyberNeon';
import { monochromeGalleryPreset } from './monochromeGallery';
import { oceanCobaltPreset } from './oceanCobalt';
import { purpleNeonPreset } from './purpleNeon';
import { sunsetAmberPreset } from './sunsetAmber';
import { vitrineEmeraldPreset } from './vitrineEmerald';

export const DEFAULT_THEME_PRESET_ID = 'vitrine_emerald';

/**
 * Registro central dos visuais do Katalogo.
 * Para adicionar um novo tema com suporte automático a claro/escuro:
 * 1. Crie um arquivo em `src/theme/presets/meuTema.ts` usando `defineThemePreset(...)`
 * 2. Importe e adicione o preset neste array `THEME_PRESETS` (1 linha)
 */
export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  vitrineEmeraldPreset,
  cyberNeonPreset,
  purpleNeonPreset,
  sunsetAmberPreset,
  oceanCobaltPreset,
  berryVelvetPreset,
  monochromeGalleryPreset,
];

export type BuiltInThemePresetId =
  | 'vitrine_emerald'
  | 'cyber_neon'
  | 'purple_neon'
  | 'sunset_amber'
  | 'ocean_cobalt'
  | 'berry_velvet'
  | 'monochrome_gallery';

export type ThemePresetId = BuiltInThemePresetId | (string & {});

export const THEME_PRESET_MAP: Record<string, ThemePresetDefinition> = Object.fromEntries(
  THEME_PRESETS.map((preset) => [preset.id, preset])
);

export function getThemePreset(presetId?: string | null): ThemePresetDefinition {
  if (presetId && THEME_PRESET_MAP[presetId]) {
    return THEME_PRESET_MAP[presetId];
  }
  return vitrineEmeraldPreset;
}

export function resolveKatalogoTheme(
  presetId?: string | null,
  mode?: ThemeMode | string | null
): KatalogoTheme {
  const preset = getThemePreset(presetId);
  const resolvedMode: ThemeMode = mode === 'light' ? 'light' : 'dark';
  return preset.modes[resolvedMode];
}

export {
  berryVelvetPreset,
  cyberNeonPreset,
  monochromeGalleryPreset,
  oceanCobaltPreset,
  purpleNeonPreset,
  sunsetAmberPreset,
  vitrineEmeraldPreset,
};
