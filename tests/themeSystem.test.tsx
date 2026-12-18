import './setup';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import SettingsScreen from '../src/app/(tabs)/settings';
import {
  DEFAULT_THEME_TOKENS,
  defineThemePreset,
  getKatalogoTheme,
  hexToRgba,
  resolveKatalogoTheme,
  THEME_PRESET_STORAGE_KEY,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
  ThemeColors,
} from '../src/theme';
import { cleanup, renderWithProviders } from './frontendTestUtils';

afterEach(async () => {
  await cleanup();
});

const REQUIRED_COLOR_KEYS: Array<keyof ThemeColors> = [
  'background',
  'surface',
  'surfaceElevated',
  'surfaceMuted',
  'border',
  'text',
  'textSecondary',
  'textMuted',
  'primary',
  'primaryText',
  'primarySoft',
  'accent',
  'accentSoft',
  'success',
  'successSoft',
  'warning',
  'warningSoft',
  'danger',
  'dangerSoft',
  'info',
  'infoSoft',
];

test('todos os presets em THEME_PRESETS possuem IDs únicos, tokens válidos e modos dark + light completos', () => {
  assert.ok(THEME_PRESETS.length >= 7, 'Deve haver pelo menos 7 visuais cadastrados');
  const seenIds = new Set<string>();

  for (const preset of THEME_PRESETS) {
    assert.ok(preset.id.trim().length > 0, 'Preset deve possuir id');
    assert.ok(!seenIds.has(preset.id), `ID duplicado em THEME_PRESETS: ${preset.id}`);
    seenIds.add(preset.id);

    assert.ok(preset.name.trim().length > 0, `Preset ${preset.id} precisa de name`);
    assert.ok(preset.description.trim().length > 0, `Preset ${preset.id} precisa de description`);
    assert.ok(preset.icon.trim().length > 0, `Preset ${preset.id} precisa de icon`);

    for (const [tokenKey, tokenVal] of Object.entries(preset.tokens)) {
      assert.equal(
        typeof tokenVal,
        'number',
        `Token ${tokenKey} de ${preset.id} deve ser numérico`
      );
    }

    // Modo Escuro obrigatório
    const dark = preset.modes.dark;
    assert.equal(dark.isDark, true);
    assert.equal(dark.statusBarStyle, 'light');
    assert.equal(dark.presetId, preset.id);
    assert.equal(dark.mode, 'dark');

    // Modo Claro obrigatório
    const light = preset.modes.light;
    assert.equal(light.isDark, false);
    assert.equal(light.statusBarStyle, 'dark');
    assert.equal(light.presetId, preset.id);
    assert.equal(light.mode, 'light');

    for (const colorKey of REQUIRED_COLOR_KEYS) {
      assert.ok(
        typeof dark.colors[colorKey] === 'string' && dark.colors[colorKey].length > 0,
        `${preset.id}.dark.${colorKey} ausente`
      );
      assert.ok(
        typeof light.colors[colorKey] === 'string' && light.colors[colorKey].length > 0,
        `${preset.id}.light.${colorKey} ausente`
      );
    }
  }
});

test('hexToRgba e defineThemePreset geram paletas completas, aceitam overrides e validam campos obrigatórios', () => {
  assert.equal(hexToRgba('#fff', 0.5), 'rgba(255, 255, 255, 0.5)');
  assert.equal(hexToRgba('#10B981', 0.16), 'rgba(16, 185, 129, 0.16)');
  assert.equal(hexToRgba('rgba(1, 2, 3, 0.4)', 0.9), 'rgba(1, 2, 3, 0.4)');

  const custom = defineThemePreset({
    id: 'test_custom',
    name: 'Teste Custom',
    description: 'Tema de teste para validação da factory.',
    icon: 'sparkles-outline',
    tokens: { cardRadius: 20 },
    modes: {
      dark: {
        background: '#111111',
        surface: '#222222',
        surfaceElevated: '#333333',
        surfaceMuted: '#181818',
        border: '#444444',
        text: '#FFFFFF',
        textSecondary: '#DDDDDD',
        textMuted: '#AAAAAA',
        primary: '#10B981',
        primaryText: '#000000',
        accent: '#F59E0B',
      },
      light: {
        background: '#FAFAFA',
        surface: '#FFFFFF',
        surfaceElevated: '#F0F0F0',
        surfaceMuted: '#E5E5E5',
        border: '#CCCCCC',
        text: '#111111',
        textSecondary: '#333333',
        textMuted: '#666666',
        primary: '#059669',
        primaryText: '#FFFFFF',
        accent: '#D97706',
        danger: '#991B1B',
      },
    },
  });

  assert.equal(custom.tokens.cardRadius, 20);
  assert.equal(custom.tokens.boxRadius, DEFAULT_THEME_TOKENS.boxRadius);
  assert.equal(custom.modes.dark.name, 'Teste Custom (Escuro)');
  assert.equal(custom.modes.light.name, 'Teste Custom (Claro)');
  assert.equal(custom.modes.dark.colors.primarySoft, 'rgba(16, 185, 129, 0.16)');
  assert.equal(custom.modes.light.colors.primarySoft, 'rgba(5, 150, 105, 0.12)');
  assert.equal(custom.modes.light.colors.danger, '#991B1B');
  assert.equal(custom.modes.light.colors.dangerSoft, 'rgba(153, 27, 27, 0.12)');

  assert.throws(
    () =>
      defineThemePreset({
        id: 'broken_theme',
        name: 'Quebrado',
        description: 'Sem modo claro',
        icon: 'alert-outline',
        modes: {
          dark: custom.modes.dark.colors,
        } as any,
      }),
    /modes\.dark.*modes\.light/
  );
});

test('getKatalogoTheme mantém retrocompatibilidade e resolveKatalogoTheme faz fallback seguro', () => {
  assert.equal(getKatalogoTheme('dark').name, 'Escuro Vitrine');
  assert.equal(getKatalogoTheme('light').name, 'Claro Mercado');

  const fallback = resolveKatalogoTheme('visual_que_nao_existe', 'light');
  assert.equal(fallback.presetId, 'vitrine_emerald');
  assert.equal(fallback.mode, 'light');
  assert.equal(fallback.name, 'Claro Mercado');
});

test('SettingsScreen exibe todos os visuais, alterna preset + claro/escuro e restaura do AsyncStorage', async () => {
  const screen = await renderWithProviders(<SettingsScreen />);

  for (const preset of THEME_PRESETS) {
    assert.ok(
      screen.getByTestId(`theme-preset-${preset.id}`),
      `Preset ${preset.id} deve estar visível no seletor`
    );
  }

  assert.ok(screen.getByText('Escuro Vitrine'));

  await screen.firePress(screen.getByTestId('theme-preset-purple_neon'));
  assert.ok(screen.getByText('Roxo Neon (Escuro)'));

  await screen.firePress(screen.getByTestId('theme-mode-light'));
  assert.ok(screen.getByText('Roxo Neon (Claro)'));

  await screen.firePress(screen.getByTestId('theme-preset-cyber_neon'));
  assert.ok(screen.getByText('Neon Arcade (Claro)'));

  const savedPreset = await AsyncStorage.getItem(THEME_PRESET_STORAGE_KEY);
  const savedMode = await AsyncStorage.getItem(THEME_STORAGE_KEY);
  assert.equal(savedPreset, 'cyber_neon');
  assert.equal(savedMode, 'light');

  // Limpa apenas o DOM sem zerar AsyncStorage? cleanup() limpa o mock, então testamos pré-populado em seguida
  await cleanup();

  await AsyncStorage.setItem(THEME_PRESET_STORAGE_KEY, 'sunset_amber');
  await AsyncStorage.setItem(THEME_STORAGE_KEY, 'light');
  const restored = await renderWithProviders(<SettingsScreen />);
  assert.ok(restored.getByText('Âmbar Retrô (Claro)'));

  await restored.firePress(restored.getByTestId('theme-mode-dark'));
  assert.ok(restored.getByText('Âmbar Retrô (Escuro)'));
});
