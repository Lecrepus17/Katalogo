import { Platform } from 'react-native';
import type { VisualStyleId } from './visualStyles';

export interface VisualStyleFontSet {
  /** Fonte display para títulos de seção, cabeçalhos e nomes de item */
  display?: string;
  /** Fonte serifada para leitura editorial e legendas de acervo */
  serif?: string;
  /** Fonte serifada de destaque */
  serifBold?: string;
  /** Fonte monoespaçada para códigos, volumes e metadados técnicos */
  mono?: string;
  /** Fonte UI / controles */
  sans?: string;
}

const FALLBACK_SERIF = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  web: 'Georgia, "Palatino Linotype", "Book Antiqua", serif',
  default: 'serif',
});

const FALLBACK_MONO = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  web: 'ui-monospace, Consolas, "Courier New", monospace',
  default: 'monospace',
});

/**
 * Resolve o conjunto tipográfico offline-first para cada um dos 10 estilos gráficos.
 * Zero dependências externas: usa exclusivamente fontes nativas da plataforma (Hermes-safe).
 */
export function resolveVisualStyleFonts(styleId: VisualStyleId): VisualStyleFontSet {
  switch (styleId) {
    case 'arcade_crt':
      return {
        display: FALLBACK_MONO,
        serif: FALLBACK_MONO,
        serifBold: FALLBACK_MONO,
        mono: FALLBACK_MONO,
        sans: FALLBACK_MONO,
      };

    case 'museu_galeria':
    case 'caderno_colecionador':
    case 'polaroid_retro':
      return {
        display: FALLBACK_SERIF,
        serif: FALLBACK_SERIF,
        serifBold: FALLBACK_SERIF,
        mono: FALLBACK_MONO,
        sans: undefined,
      };

    case 'e_ink':
      return {
        display: FALLBACK_SERIF,
        serif: FALLBACK_SERIF,
        serifBold: FALLBACK_SERIF,
        mono: FALLBACK_MONO,
        sans: undefined,
      };

    case 'etiqueta_mercado':
    case 'metal_escovado':
    case 'neo_brutal':
    case 'vitrine_vidro':
    case 'soft_craft':
    default:
      return {
        display: undefined,
        serif: undefined,
        serifBold: undefined,
        mono: FALLBACK_MONO,
        sans: undefined,
      };
  }
}
