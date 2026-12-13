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

export interface KatalogoTheme {
  id: ThemeMode;
  name: string;
  description: string;
  isDark: boolean;
  statusBarStyle: 'light' | 'dark';
  colors: ThemeColors;
}

export const DARK_VITRINE_THEME: KatalogoTheme = {
  id: 'dark',
  name: 'Escuro Vitrine',
  description: 'Contraste elegante de prateleira para destacar fotos e cores das latas.',
  isDark: true,
  statusBarStyle: 'light',
  colors: {
    background: '#0B0F17',
    surface: '#131A26',
    surfaceElevated: '#1B2434',
    surfaceMuted: '#0F1520',
    border: '#263248',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    primary: '#10B981',
    primaryText: '#041C13',
    primarySoft: 'rgba(16, 185, 129, 0.16)',
    accent: '#F59E0B',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    success: '#22C55E',
    successSoft: 'rgba(34, 197, 94, 0.16)',
    warning: '#F59E0B',
    warningSoft: 'rgba(245, 158, 11, 0.16)',
    danger: '#EF4444',
    dangerSoft: 'rgba(239, 68, 68, 0.16)',
    info: '#38BDF8',
    infoSoft: 'rgba(56, 189, 248, 0.16)',
  },
};

export const LIGHT_MARKET_THEME: KatalogoTheme = {
  id: 'light',
  name: 'Claro Mercado',
  description: 'Máxima legibilidade sob iluminação forte de supermercados e lojas.',
  isDark: false,
  statusBarStyle: 'dark',
  colors: {
    background: '#F4F7FB',
    surface: '#FFFFFF',
    surfaceElevated: '#EEF2F7',
    surfaceMuted: '#E2E8F0',
    border: '#CBD5E1',
    text: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    primary: '#059669',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(5, 150, 105, 0.12)',
    accent: '#D97706',
    accentSoft: 'rgba(217, 119, 6, 0.12)',
    success: '#16A34A',
    successSoft: 'rgba(22, 163, 74, 0.12)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.12)',
    danger: '#DC2626',
    dangerSoft: 'rgba(220, 38, 38, 0.12)',
    info: '#0284C7',
    infoSoft: 'rgba(2, 132, 199, 0.12)',
  },
};

export function getKatalogoTheme(mode: ThemeMode | string | null | undefined): KatalogoTheme {
  return mode === 'light' ? LIGHT_MARKET_THEME : DARK_VITRINE_THEME;
}
