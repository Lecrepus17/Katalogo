import { Platform, ViewStyle } from 'react-native';
import { hexToRgba } from './createThemePreset';
import { resolveVisualStyleFonts, VisualStyleFontSet } from './typography';
import { KatalogoTheme, ThemeColors, ThemeVisualTokens } from './types';

export type VisualStyleId =
  | 'vitrine_vidro'
  | 'museu_galeria'
  | 'neo_brutal'
  | 'arcade_crt'
  | 'caderno_colecionador'
  | 'etiqueta_mercado'
  | 'metal_escovado'
  | 'polaroid_retro'
  | 'soft_craft'
  | 'e_ink';

export const VISUAL_STYLE_ORDER: readonly VisualStyleId[] = [
  'vitrine_vidro',
  'museu_galeria',
  'neo_brutal',
  'arcade_crt',
  'caderno_colecionador',
  'etiqueta_mercado',
  'metal_escovado',
  'polaroid_retro',
  'soft_craft',
  'e_ink',
];

export const DEFAULT_VISUAL_STYLE_ID: VisualStyleId = 'vitrine_vidro';

export type VisualBgPattern =
  | 'none'
  | 'grain'
  | 'scanlines'
  | 'grid'
  | 'dots'
  | 'stripes';

export interface VisualStyleDefinition {
  id: VisualStyleId;
  name: string;
  shortName: string;
  subtitle: string;
  badge: string;
  description: string;
  icon: string;
  previewSwatches: readonly string[];
}

export interface VisualStyleRadii {
  card: number;
  cardCompact: number;
  box: number;
  button: number;
  badge: number;
  input: number;
  chip: number;
  modal: number;
  tabBar: number;
}

export interface VisualStyleSurfaces {
  /** Cor de texto/ícone de alto contraste sobre fundos `colors.primary` */
  onPrimary: string;
  /** Fundo principal de card permitindo respirar o gradiente atmosférico */
  cardBg: string;
  /** Fundo de bloco/card elevado interno */
  cardElevatedBg: string;
  /** Fundo do header de navegação */
  headerBg: string;
  /** Fundo da barra inferior */
  tabBarBg: string;
  /** Faixa sólida de seção/destaque */
  inkBarBg: string;
  inkBarText: string;
  /** Borda forte para contornos, destaques e divisores */
  borderStrong: string;
  /** Largura de borda padrão do estilo */
  borderWidth: number;
  /** Estilo da borda ('solid' ou 'dashed') */
  borderStyle: 'solid' | 'dashed';
  /** Destaque sutil no topo da borda (vidro/metal/soft craft) */
  topHighlightColor?: string;
  /** Cor de sombra sólida deslocada (neo-brutalismo) */
  hardShadowColor?: string;
  /** Valor CSS de backdrop-filter (usado exclusivamente na Web) */
  webBackdropBlur?: string;
}

export interface VisualStyleGradient {
  baseStart: string;
  baseEnd: string;
  topOrbColor: string;
  topOrbOpacity: number;
  topOrbAlign: 'left' | 'right';
  bottomOrbColor: string;
  bottomOrbOpacity: number;
  webCssBackground: string;
  bgPattern: VisualBgPattern;
}

export interface VisualStyleFlags {
  useFloatingTabBar: boolean;
  useInkSectionBars: boolean;
  useBracketMeta: boolean;
  useCompactDensity: boolean;
  usePhotoFrame: boolean;
  useHardShadow: boolean;
  useDashedBorders: boolean;
  useSpecularEdge: boolean;
}

export interface VisualStyleTokens {
  id: VisualStyleId;
  definition: VisualStyleDefinition;
  radii: VisualStyleRadii;
  surfaces: VisualStyleSurfaces;
  gradient: VisualStyleGradient;
  fonts: VisualStyleFontSet;
  flags: VisualStyleFlags;
}

export const VISUAL_STYLE_DEFINITIONS: Record<VisualStyleId, VisualStyleDefinition> = {
  vitrine_vidro: {
    id: 'vitrine_vidro',
    name: 'Vitrine de Vidro',
    shortName: 'Vitrine Vidro',
    subtitle: 'Vidro fumê + barra flutuante',
    badge: 'Vidro Fumê',
    description:
      'Cards em vidro fumê translúcido, cantos suaves, pills arredondadas, luz superior sutil e barra inferior flutuante em cápsula.',
    icon: 'scan-outline',
    previewSwatches: ['#0B0F17', '#162033', '#10B981', '#E2E8F0'],
  },
  museu_galeria: {
    id: 'museu_galeria',
    name: 'Galeria & Museu',
    shortName: 'Museu',
    subtitle: 'Editorial serifado & grão fino',
    badge: 'Curadoria',
    description:
      'Exposição museológica com molduras retas de precisão, títulos serifados, faixas sólidas de curadoria e textura sutil de papel.',
    icon: 'easel-outline',
    previewSwatches: ['#0E0E10', '#18181B', '#C9A24B', '#F4F1EA'],
  },
  neo_brutal: {
    id: 'neo_brutal',
    name: 'Neo-Brutalismo Pop',
    shortName: 'Neo-Brutal',
    subtitle: 'Bordas grossas & sombra sólida',
    badge: 'Pop Bold',
    description:
      'Inspirado em artes pop de latinhas e pôsteres: bordas de 2.5px, sombra sólida deslocada sem desfoque e impacto gráfico máximo.',
    icon: 'square-outline',
    previewSwatches: ['#0C0D12', '#171A24', '#F43F5E', '#F8FAFC'],
  },
  arcade_crt: {
    id: 'arcade_crt',
    name: 'Terminal Arcade CRT',
    shortName: 'Arcade CRT',
    subtitle: 'Monoespaçado & scanlines',
    badge: 'Scanlines',
    description:
      'Clima fliperama e vending machine retrô: 100% monoespaçado, cantos 0px, bordas tracejadas, scanlines sutis e rótulos [ 473 mL ].',
    icon: 'terminal-outline',
    previewSwatches: ['#040A08', '#0A1712', '#22C55E', '#E6FAF0'],
  },
  caderno_colecionador: {
    id: 'caderno_colecionador',
    name: 'Diário de Colecionador',
    shortName: 'Diário',
    subtitle: 'Grade milimetrada & papel',
    badge: 'Milimetrado',
    description:
      'Caderno de campo e fichas catalográficas: grade milimetrada no fundo, tons de papel quente no claro, couro escuro e tipografia serif + mono.',
    icon: 'journal-outline',
    previewSwatches: ['#120F0B', '#1E1912', '#D97706', '#EFE7D4'],
  },
  etiqueta_mercado: {
    id: 'etiqueta_mercado',
    name: 'Gôndola Industrial',
    shortName: 'Gôndola',
    subtitle: 'Compacto p/ consulta rápida',
    badge: 'Mercado',
    description:
      'Design suíço industrial focado em velocidade no supermercado: densidade compacta, pills em cápsula, mono nos códigos e fundo ultra limpo.',
    icon: 'barcode-outline',
    previewSwatches: ['#0A0D10', '#14191F', '#38BDF8', '#F1F5F9'],
  },
  metal_escovado: {
    id: 'metal_escovado',
    name: 'Alumínio Escovado',
    shortName: 'Alumínio',
    subtitle: 'Estrias metálicas & aresta',
    badge: 'Alumínio',
    description:
      'Homenagem às latinhas e miniaturas diecast: textura diagonal discreta, borda superior especular e cantos chanfrados técnicos.',
    icon: 'hardware-chip-outline',
    previewSwatches: ['#0D1014', '#1A2028', '#94A3B8', '#E2E8F0'],
  },
  polaroid_retro: {
    id: 'polaroid_retro',
    name: 'Álbum Polaroid',
    shortName: 'Polaroid',
    subtitle: 'Moldura de foto & fundo pontilhado',
    badge: 'Álbum Foto',
    description:
      'Fotografia instantânea de coleção: moldura destacada em cada foto, fundo pontilhado sutil, sombra leve de papel e legendas serifadas.',
    icon: 'camera-outline',
    previewSwatches: ['#12100E', '#1F1B18', '#F59E0B', '#F8F5EE'],
  },
  soft_craft: {
    id: 'soft_craft',
    name: 'Soft Craft',
    shortName: 'Soft Craft',
    subtitle: 'Camadas foscas & cantos macios',
    badge: 'Premium',
    description:
      'Superfícies foscas estilo Linear/Craft: cantos bem generosos, borda superior suave e barra inferior flutuante leve sem blur pesado.',
    icon: 'layers-outline',
    previewSwatches: ['#080A0F', '#141824', '#6366F1', '#EEF2F7'],
  },
  e_ink: {
    id: 'e_ink',
    name: 'E-Ink Contraste Puro',
    shortName: 'E-Ink Puro',
    subtitle: 'OLED absoluto & papel fosco',
    badge: 'Acessível',
    description:
      'Preto absoluto no escuro e papel fosco no claro, sem orbes de fundo, bordas nítidas de 1.5px e máxima legibilidade ao sol.',
    icon: 'contrast-outline',
    previewSwatches: ['#000000', '#0B0B0C', '#FFFFFF', '#FAF9F5'],
  },
};

export function getAvailableVisualStyles(): VisualStyleDefinition[] {
  return VISUAL_STYLE_ORDER.map((id) => VISUAL_STYLE_DEFINITIONS[id]);
}

export function normalizeVisualStyleId(raw?: string | null): VisualStyleId {
  if (!raw || typeof raw !== 'string') return DEFAULT_VISUAL_STYLE_ID;
  const trimmed = raw.trim().toLowerCase();

  if (
    trimmed === 'vitrine_vidro' ||
    trimmed === 'vitrine' ||
    trimmed === 'vidro' ||
    trimmed === 'glass' ||
    trimmed === 'cris_glass'
  ) {
    return 'vitrine_vidro';
  }
  if (
    trimmed === 'museu_galeria' ||
    trimmed === 'museu' ||
    trimmed === 'galeria' ||
    trimmed === 'editorial'
  ) {
    return 'museu_galeria';
  }
  if (trimmed === 'neo_brutal' || trimmed === 'neobrutal' || trimmed === 'brutal' || trimmed === 'pop') {
    return 'neo_brutal';
  }
  if (
    trimmed === 'arcade_crt' ||
    trimmed === 'arcade' ||
    trimmed === 'crt' ||
    trimmed === 'crt_terminal' ||
    trimmed === 'terminal'
  ) {
    return 'arcade_crt';
  }
  if (
    trimmed === 'caderno_colecionador' ||
    trimmed === 'caderno' ||
    trimmed === 'diario' ||
    trimmed === 'moleskine' ||
    trimmed === 'caderno_campo'
  ) {
    return 'caderno_colecionador';
  }
  if (
    trimmed === 'etiqueta_mercado' ||
    trimmed === 'etiqueta' ||
    trimmed === 'gondola' ||
    trimmed === 'mercado' ||
    trimmed === 'industrial' ||
    trimmed === 'suico_industrial'
  ) {
    return 'etiqueta_mercado';
  }
  if (
    trimmed === 'metal_escovado' ||
    trimmed === 'metal' ||
    trimmed === 'aluminio' ||
    trimmed === 'aluminum'
  ) {
    return 'metal_escovado';
  }
  if (
    trimmed === 'polaroid_retro' ||
    trimmed === 'polaroid' ||
    trimmed === 'album' ||
    trimmed === 'foto'
  ) {
    return 'polaroid_retro';
  }
  if (
    trimmed === 'soft_craft' ||
    trimmed === 'soft' ||
    trimmed === 'craft' ||
    trimmed === 'linear'
  ) {
    return 'soft_craft';
  }
  if (trimmed === 'e_ink' || trimmed === 'eink' || trimmed === 'kindle' || trimmed === 'oled') {
    return 'e_ink';
  }

  return DEFAULT_VISUAL_STYLE_ID;
}

/**
 * Calcula cor de texto de alto contraste (#09090B ou #FFFFFF) sobre um fundo hexadecimal.
 */
export function getContrastingTextColor(bgHex: string): '#09090B' | '#FFFFFF' {
  const clean = String(bgHex || '').replace('#', '').trim();
  const hex =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (hex.length !== 6) return '#FFFFFF';

  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };

  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#FFFFFF';

  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.42 ? '#09090B' : '#FFFFFF';
}

/**
 * Adapta superfícies neutras em estilos opinativos (e_ink, caderno, museu, crt, metal),
 * preservando integralmente as cores semânticas e de destaque (`primary`, `accent`, etc.) do tema.
 */
export function resolveStyledThemeColors(
  theme: KatalogoTheme,
  styleId: VisualStyleId
): ThemeColors {
  const base = theme.colors;
  const isDark = theme.isDark;

  if (styleId === 'e_ink') {
    return {
      ...base,
      background: isDark ? '#000000' : '#FAF9F5',
      surface: isDark ? '#0B0B0C' : '#FFFFFF',
      surfaceElevated: isDark ? '#141416' : '#F0EFE9',
      surfaceMuted: isDark ? '#1D1D20' : '#E5E3DA',
      border: isDark ? '#3F3F46' : '#262626',
      text: isDark ? '#FFFFFF' : '#0A0A0A',
      textSecondary: isDark ? '#E4E4E7' : '#262626',
      textMuted: isDark ? '#A1A1AA' : '#4A4A4A',
    };
  }

  if (styleId === 'caderno_colecionador') {
    return {
      ...base,
      background: isDark ? '#120F0B' : '#EFE7D4',
      surface: isDark ? '#1B1610' : '#FAF6EB',
      surfaceElevated: isDark ? '#251E16' : '#F1E9D7',
      surfaceMuted: isDark ? '#16120D' : '#E4DAC2',
      border: isDark ? '#3D3225' : '#C4B699',
      text: isDark ? '#F5EFE2' : '#1E1810',
      textSecondary: isDark ? '#D1C4AD' : '#423728',
      textMuted: isDark ? '#9E8F76' : '#655742',
    };
  }

  if (styleId === 'museu_galeria') {
    return {
      ...base,
      background: isDark ? '#0E0E10' : '#F4F1EA',
      surface: isDark ? '#161619' : '#FDFCF8',
      surfaceElevated: isDark ? '#1F1F24' : '#ECE8DF',
      surfaceMuted: isDark ? '#121215' : '#E2DDD1',
      border: isDark ? '#303036' : '#C6BFB0',
      text: isDark ? '#F5F3EE' : '#161513',
      textSecondary: isDark ? '#C9C4BA' : '#3C3933',
      textMuted: isDark ? '#928D84' : '#605B51',
    };
  }

  if (styleId === 'arcade_crt') {
    return {
      ...base,
      background: isDark ? '#040A08' : '#E5F2EC',
      surface: isDark ? '#091510' : '#F2FAF6',
      surfaceElevated: isDark ? '#10221A' : '#DFF0E8',
      surfaceMuted: isDark ? '#06100C' : '#CEE6DB',
      border: isDark ? '#1F4A39' : '#73A690',
      text: isDark ? '#EAFBF3' : '#092117',
      textSecondary: isDark ? '#A7E3C6' : '#1D4735',
      textMuted: isDark ? '#69B090' : '#3B6E58',
    };
  }

  if (styleId === 'metal_escovado') {
    return {
      ...base,
      background: isDark ? '#0D1014' : '#E6EAEE',
      surface: isDark ? '#161B22' : '#F6F8FA',
      surfaceElevated: isDark ? '#202731' : '#E9EEF3',
      surfaceMuted: isDark ? '#11161C' : '#DAE1E8',
      border: isDark ? '#343F4E' : '#B5C0CC',
      text: isDark ? '#F1F5F9' : '#111827',
      textSecondary: isDark ? '#C4CFDC' : '#334155',
      textMuted: isDark ? '#8B99AA' : '#566579',
    };
  }

  return base;
}

/**
 * Formata cor RGBA sem espaços internos para compatibilidade total entre
 * CSS Web, parser JS do React Native e parser C++ CSSBackgroundImage.h no Android/iOS.
 */
function hexToRgbaCss(hex: string, alpha: number): string {
  const clean = String(hex || '').replace('#', '').trim();
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const a = Number(Math.max(0, Math.min(1, alpha)).toFixed(3));
  if (expanded.length !== 6) return `rgba(18,18,20,${a})`;
  const r = parseInt(expanded.slice(0, 2), 16);
  const g = parseInt(expanded.slice(2, 4), 16);
  const b = parseInt(expanded.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(18,18,20,${a})`;
  }
  return `rgba(${r},${g},${b},${a})`;
}

function buildAtmosphericGradient(
  styledColors: ThemeColors,
  styleId: VisualStyleId,
  isDark: boolean
): VisualStyleGradient {
  const baseStart = styleId === 'e_ink' ? styledColors.background : styledColors.surfaceElevated;
  const baseEnd = styledColors.background;
  const topOrbColor = styledColors.primary;
  const bottomOrbColor = styledColors.accent;

  const topOrbAlign: 'left' | 'right' =
    styleId === 'museu_galeria' || styleId === 'caderno_colecionador' || styleId === 'polaroid_retro'
      ? 'right'
      : 'left';

  let topOrbOpacity = isDark ? 0.24 : 0.1;
  let bottomOrbOpacity = isDark ? 0.14 : 0.06;

  if (styleId === 'e_ink') {
    topOrbOpacity = 0;
    bottomOrbOpacity = 0;
  } else if (styleId === 'vitrine_vidro' || styleId === 'soft_craft') {
    topOrbOpacity = isDark ? 0.3 : 0.13;
    bottomOrbOpacity = isDark ? 0.19 : 0.09;
  } else if (styleId === 'etiqueta_mercado') {
    topOrbOpacity = isDark ? 0.12 : 0.05;
    bottomOrbOpacity = isDark ? 0.06 : 0.03;
  } else if (styleId === 'arcade_crt') {
    topOrbOpacity = isDark ? 0.22 : 0.09;
    bottomOrbOpacity = isDark ? 0.14 : 0.06;
  } else if (styleId === 'neo_brutal') {
    topOrbOpacity = isDark ? 0.18 : 0.09;
    bottomOrbOpacity = isDark ? 0.12 : 0.06;
  } else if (styleId === 'metal_escovado') {
    topOrbOpacity = isDark ? 0.16 : 0.08;
    bottomOrbOpacity = isDark ? 0.12 : 0.06;
  }

  const topPos = topOrbAlign === 'right' ? '86% 10%' : '14% 8%';
  const botPos = topOrbAlign === 'right' ? '12% 88%' : '88% 84%';

  const topMidOpacity = Number((topOrbOpacity * 0.42).toFixed(3));
  const botMidOpacity = Number((bottomOrbOpacity * 0.42).toFixed(3));

  const webCssBackground =
    styleId === 'e_ink'
      ? 'none'
      : [
          `radial-gradient(circle at ${topPos}, ${hexToRgbaCss(topOrbColor, topOrbOpacity)} 0%, ${hexToRgbaCss(topOrbColor, topMidOpacity)} 30%, ${hexToRgbaCss(topOrbColor, 0)} 60%)`,
          `radial-gradient(circle at ${botPos}, ${hexToRgbaCss(bottomOrbColor, bottomOrbOpacity)} 0%, ${hexToRgbaCss(bottomOrbColor, botMidOpacity)} 32%, ${hexToRgbaCss(bottomOrbColor, 0)} 62%)`,
          `linear-gradient(180deg, ${baseStart} 0%, ${baseEnd} 100%)`,
        ].join(', ');

  const bgPattern: VisualBgPattern =
    styleId === 'arcade_crt'
      ? 'scanlines'
      : styleId === 'caderno_colecionador'
      ? 'grid'
      : styleId === 'museu_galeria'
      ? 'grain'
      : styleId === 'polaroid_retro'
      ? 'dots'
      : styleId === 'metal_escovado'
      ? 'stripes'
      : 'none';

  return {
    baseStart,
    baseEnd,
    topOrbColor,
    topOrbOpacity,
    topOrbAlign,
    bottomOrbColor,
    bottomOrbOpacity,
    webCssBackground,
    bgPattern,
  };
}

export function resolveVisualStyleTokens(
  baseTheme: KatalogoTheme,
  styledColors: ThemeColors,
  styleId: VisualStyleId
): VisualStyleTokens {
  const isDark = baseTheme.isDark;
  const resolvedId = normalizeVisualStyleId(styleId);
  const definition = VISUAL_STYLE_DEFINITIONS[resolvedId];
  const fonts = resolveVisualStyleFonts(resolvedId);
  const gradient = buildAtmosphericGradient(styledColors, resolvedId, isDark);
  const onPrimary = getContrastingTextColor(styledColors.primary);

  switch (resolvedId) {
    case 'museu_galeria':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 3,
          cardCompact: 2,
          box: 3,
          button: 3,
          badge: 0,
          input: 3,
          chip: 2,
          modal: 6,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.92 : 0.94),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.94 : 0.96),
          headerBg: hexToRgba(styledColors.background, isDark ? 0.95 : 0.96),
          tabBarBg: styledColors.surface,
          inkBarBg: isDark ? '#EAE4D7' : '#161513',
          inkBarText: isDark ? '#141312' : '#FAF8F3',
          borderStrong: isDark ? '#4B4942' : '#2C2A25',
          borderWidth: 1,
          borderStyle: 'solid',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: true,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: false,
        },
      };

    case 'neo_brutal':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 4,
          cardCompact: 3,
          box: 4,
          button: 4,
          badge: 2,
          input: 4,
          chip: 4,
          modal: 6,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: styledColors.surface,
          cardElevatedBg: styledColors.surfaceElevated,
          headerBg: styledColors.surface,
          tabBarBg: styledColors.surface,
          inkBarBg: styledColors.primary,
          inkBarText: onPrimary,
          borderStrong: isDark ? styledColors.primary : '#0F172A',
          borderWidth: 2.5,
          borderStyle: 'solid',
          hardShadowColor: isDark ? '#000000' : '#0F172A',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: true,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: true,
          useDashedBorders: false,
          useSpecularEdge: false,
        },
      };

    case 'arcade_crt':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 0,
          cardCompact: 0,
          box: 0,
          button: 0,
          badge: 0,
          input: 0,
          chip: 0,
          modal: 0,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.88 : 0.92),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.92 : 0.95),
          headerBg: styledColors.surface,
          tabBarBg: styledColors.surface,
          inkBarBg: styledColors.surfaceElevated,
          inkBarText: styledColors.primary,
          borderStrong: styledColors.primary,
          borderWidth: 1.5,
          borderStyle: 'dashed',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: true,
          useBracketMeta: true,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: true,
          useSpecularEdge: false,
        },
      };

    case 'caderno_colecionador':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 6,
          cardCompact: 4,
          box: 6,
          button: 5,
          badge: 2,
          input: 5,
          chip: 4,
          modal: 10,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.92 : 0.95),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.94 : 0.97),
          headerBg: hexToRgba(styledColors.background, isDark ? 0.95 : 0.96),
          tabBarBg: styledColors.surface,
          inkBarBg: isDark ? '#2B2318' : '#2E261B',
          inkBarText: '#F6EFE2',
          borderStrong: isDark ? '#544533' : '#6A5B44',
          borderWidth: 1,
          borderStyle: 'solid',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: false,
          useBracketMeta: true,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: false,
        },
      };

    case 'etiqueta_mercado':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 10,
          cardCompact: 8,
          box: 10,
          button: 999,
          badge: 999,
          input: 8,
          chip: 999,
          modal: 14,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.95 : 0.98),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.96 : 0.98),
          headerBg: styledColors.surface,
          tabBarBg: styledColors.surface,
          inkBarBg: styledColors.surfaceElevated,
          inkBarText: styledColors.text,
          borderStrong: styledColors.text,
          borderWidth: 1,
          borderStyle: 'solid',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: false,
          useBracketMeta: false,
          useCompactDensity: true,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: false,
        },
      };

    case 'metal_escovado':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 6,
          cardCompact: 5,
          box: 6,
          button: 6,
          badge: 3,
          input: 6,
          chip: 6,
          modal: 10,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.9 : 0.94),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.92 : 0.96),
          headerBg: hexToRgba(styledColors.surface, isDark ? 0.94 : 0.95),
          tabBarBg: styledColors.surface,
          inkBarBg: styledColors.surfaceElevated,
          inkBarText: styledColors.text,
          borderStrong: isDark ? '#5C6B7F' : '#64748B',
          borderWidth: 1,
          borderStyle: 'solid',
          topHighlightColor: isDark ? 'rgba(226, 232, 240, 0.28)' : 'rgba(255, 255, 255, 0.9)',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: false,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: true,
        },
      };

    case 'polaroid_retro':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 10,
          cardCompact: 8,
          box: 12,
          button: 10,
          badge: 6,
          input: 10,
          chip: 999,
          modal: 16,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: isDark ? '#1B1917' : '#FFFDF9',
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.94 : 0.97),
          headerBg: hexToRgba(styledColors.surface, isDark ? 0.94 : 0.96),
          tabBarBg: styledColors.surface,
          inkBarBg: styledColors.surfaceElevated,
          inkBarText: styledColors.text,
          borderStrong: isDark ? '#44403C' : '#D6CFC2',
          borderWidth: 1,
          borderStyle: 'solid',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: false,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: true,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: false,
        },
      };

    case 'soft_craft':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 20,
          cardCompact: 14,
          box: 20,
          button: 12,
          badge: 999,
          input: 14,
          chip: 999,
          modal: 24,
          tabBar: 24,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.9 : 0.96),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.92 : 0.97),
          headerBg: hexToRgba(styledColors.surface, isDark ? 0.9 : 0.95),
          tabBarBg: hexToRgba(styledColors.surface, isDark ? 0.92 : 0.96),
          inkBarBg: styledColors.surfaceElevated,
          inkBarText: styledColors.text,
          borderStrong: hexToRgba(isDark ? '#FFFFFF' : '#0F172A', isDark ? 0.16 : 0.14),
          borderWidth: 1,
          borderStyle: 'solid',
          topHighlightColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.85)',
        },
        flags: {
          useFloatingTabBar: true,
          useInkSectionBars: false,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: true,
        },
      };

    case 'e_ink':
      return {
        id: resolvedId,
        definition,
        fonts,
        gradient,
        radii: {
          card: 2,
          cardCompact: 2,
          box: 2,
          button: 2,
          badge: 2,
          input: 2,
          chip: 2,
          modal: 4,
          tabBar: 0,
        },
        surfaces: {
          onPrimary,
          cardBg: styledColors.surface,
          cardElevatedBg: styledColors.surfaceElevated,
          headerBg: styledColors.surface,
          tabBarBg: styledColors.surface,
          inkBarBg: isDark ? '#FFFFFF' : '#0A0A0A',
          inkBarText: isDark ? '#000000' : '#FFFFFF',
          borderStrong: isDark ? '#E4E4E7' : '#0A0A0A',
          borderWidth: 1.5,
          borderStyle: 'solid',
        },
        flags: {
          useFloatingTabBar: false,
          useInkSectionBars: true,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: false,
        },
      };

    case 'vitrine_vidro':
    default:
      return {
        id: 'vitrine_vidro',
        definition: VISUAL_STYLE_DEFINITIONS.vitrine_vidro,
        fonts,
        gradient,
        radii: {
          card: 18,
          cardCompact: 14,
          box: 18,
          button: 12,
          badge: 999,
          input: 16,
          chip: 999,
          modal: 24,
          tabBar: 24,
        },
        surfaces: {
          onPrimary,
          cardBg: hexToRgba(styledColors.surface, isDark ? 0.68 : 0.74),
          cardElevatedBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.72 : 0.78),
          headerBg: hexToRgba(styledColors.surface, isDark ? 0.74 : 0.78),
          tabBarBg: hexToRgba(styledColors.surface, isDark ? 0.8 : 0.86),
          inkBarBg: hexToRgba(styledColors.surfaceElevated, isDark ? 0.72 : 0.82),
          inkBarText: styledColors.text,
          borderStrong: hexToRgba(isDark ? '#FFFFFF' : '#0F172A', isDark ? 0.22 : 0.18),
          borderWidth: 1,
          borderStyle: 'solid',
          topHighlightColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.78)',
          webBackdropBlur: 'blur(18px) saturate(145%)',
        },
        flags: {
          useFloatingTabBar: true,
          useInkSectionBars: false,
          useBracketMeta: false,
          useCompactDensity: false,
          usePhotoFrame: false,
          useHardShadow: false,
          useDashedBorders: false,
          useSpecularEdge: true,
        },
      };
  }
}

/**
 * Combina os tokens numéricos base do preset com os raios e bordas do estilo gráfico ativo.
 */
export function buildVisualTokensForTheme(
  baseTokens: ThemeVisualTokens,
  visualStyle: VisualStyleTokens
): ThemeVisualTokens {
  return {
    ...baseTokens,
    cardRadius: visualStyle.radii.card,
    boxRadius: visualStyle.radii.box,
    buttonRadius: visualStyle.radii.button,
    chipRadius: visualStyle.radii.chip,
    inputRadius: visualStyle.radii.input,
    borderWidth: visualStyle.surfaces.borderWidth,
  };
}

/**
 * Gera estilos de superfície multiplataforma (Hermes + Web) coerentes com o estilo gráfico ativo.
 */
export function getVisualSurfaceStyle(
  visualStyle: VisualStyleTokens,
  colors: ThemeColors,
  isDark: boolean,
  variant: 'card' | 'box' | 'elevated' | 'modal' = 'box'
): ViewStyle {
  const radius =
    variant === 'card'
      ? visualStyle.radii.card
      : variant === 'modal'
      ? visualStyle.radii.modal
      : variant === 'elevated'
      ? visualStyle.radii.cardCompact
      : visualStyle.radii.box;

  const backgroundColor =
    variant === 'elevated' ? visualStyle.surfaces.cardElevatedBg : visualStyle.surfaces.cardBg;

  const baseBorderColor =
    visualStyle.id === 'neo_brutal' || visualStyle.id === 'e_ink'
      ? visualStyle.surfaces.borderStrong
      : colors.border;

  const style: Record<string, any> = {
    backgroundColor,
    borderColor: baseBorderColor,
    borderWidth: visualStyle.surfaces.borderWidth,
    borderStyle: visualStyle.surfaces.borderStyle,
    borderRadius: radius,
  };

  if (visualStyle.surfaces.topHighlightColor && variant !== 'elevated') {
    style.borderTopColor = visualStyle.surfaces.topHighlightColor;
  }

  if (visualStyle.flags.useHardShadow && visualStyle.surfaces.hardShadowColor) {
    const offset = variant === 'card' ? 3 : 4;
    if (Platform.OS === 'web') {
      style.boxShadow = `${offset}px ${offset}px 0px ${visualStyle.surfaces.hardShadowColor}`;
    } else {
      style.shadowColor = visualStyle.surfaces.hardShadowColor;
      style.shadowOffset = { width: offset, height: offset };
      style.shadowOpacity = 1;
      style.shadowRadius = 0;
      style.elevation = 5;
    }
  } else if (visualStyle.id === 'polaroid_retro' || visualStyle.id === 'soft_craft') {
    style.shadowColor = '#000000';
    style.shadowOffset = { width: 0, height: variant === 'modal' ? 12 : 4 };
    style.shadowOpacity = isDark ? 0.28 : 0.1;
    style.shadowRadius = variant === 'modal' ? 20 : 10;
    style.elevation = variant === 'modal' ? 10 : 3;
  }

  if (Platform.OS === 'web' && visualStyle.surfaces.webBackdropBlur) {
    style.backdropFilter = visualStyle.surfaces.webBackdropBlur;
  }

  return style as ViewStyle;
}
