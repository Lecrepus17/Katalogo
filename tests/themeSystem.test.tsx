import './setup';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import ShelfScreen from '../src/app/(tabs)/index';
import SettingsScreen from '../src/app/(tabs)/settings';
import { AtmosphericBackground } from '../src/components/AtmosphericBackground';
import { CustomBottomTabBar } from '../src/components/CustomBottomTabBar';
import {
  buildVisualTokensForTheme,
  DEFAULT_THEME_TOKENS,
  DEFAULT_VISUAL_STYLE_ID,
  defineThemePreset,
  getAvailableVisualStyles,
  getContrastingTextColor,
  getKatalogoTheme,
  getVisualSurfaceStyle,
  hexToRgba,
  normalizeVisualStyleId,
  resolveKatalogoTheme,
  resolveStyledThemeColors,
  resolveVisualStyleTokens,
  THEME_PRESET_STORAGE_KEY,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
  ThemeColors,
  VISUAL_STYLE_DEFINITIONS,
  VISUAL_STYLE_ORDER,
  VISUAL_STYLE_STORAGE_KEY,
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

    const dark = preset.modes.dark;
    assert.equal(dark.isDark, true);
    assert.equal(dark.statusBarStyle, 'light');
    assert.equal(dark.presetId, preset.id);
    assert.equal(dark.mode, 'dark');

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

test('todos os 10 estilos gráficos combinam com os presets em dark e light (140 combinações)', () => {
  assert.equal(VISUAL_STYLE_ORDER.length, 10, 'Devem existir exatamente 10 estilos gráficos');
  const styles = getAvailableVisualStyles();
  assert.equal(styles.length, 10);

  const seenIds = new Set<string>();
  for (const styleDef of styles) {
    assert.ok(!seenIds.has(styleDef.id), `Estilo gráfico duplicado: ${styleDef.id}`);
    seenIds.add(styleDef.id);
    assert.ok(styleDef.name.trim().length > 0);
    assert.ok(styleDef.shortName.trim().length > 0);
    assert.ok(styleDef.subtitle.trim().length > 0);
    assert.ok(styleDef.badge.trim().length > 0);
    assert.ok(styleDef.description.trim().length > 0);
    assert.ok(styleDef.icon.trim().length > 0);
    assert.ok(styleDef.previewSwatches.length >= 3);
    assert.equal(VISUAL_STYLE_DEFINITIONS[styleDef.id].id, styleDef.id);
  }

  let combinations = 0;
  for (const preset of THEME_PRESETS) {
    for (const mode of ['dark', 'light'] as const) {
      const baseTheme = preset.modes[mode];
      for (const styleId of VISUAL_STYLE_ORDER) {
        const styledColors = resolveStyledThemeColors(baseTheme, styleId);
        // Preserva sempre a cor primary do tema escolhido
        assert.equal(styledColors.primary, baseTheme.colors.primary);
        assert.equal(styledColors.accent, baseTheme.colors.accent);

        const tokens = resolveVisualStyleTokens(baseTheme, styledColors, styleId);
        assert.equal(tokens.id, styleId);
        assert.equal(typeof tokens.radii.card, 'number');
        assert.equal(typeof tokens.surfaces.borderWidth, 'number');
        assert.ok(tokens.surfaces.cardBg.length > 0);
        assert.ok(tokens.gradient.webCssBackground.length > 0);

        const mergedTokens = buildVisualTokensForTheme(baseTheme.tokens, tokens);
        assert.equal(mergedTokens.cardRadius, tokens.radii.card);
        assert.equal(mergedTokens.borderWidth, tokens.surfaces.borderWidth);

        const surface = getVisualSurfaceStyle(tokens, styledColors, baseTheme.isDark, 'card');
        assert.equal(surface.borderRadius, tokens.radii.card);

        combinations += 1;
      }
    }
  }

  assert.equal(combinations, THEME_PRESETS.length * 2 * 10);
});

test('normalizeVisualStyleId, getContrastingTextColor e overrides de superfície funcionam corretamente', () => {
  assert.equal(normalizeVisualStyleId('vitrine_vidro'), 'vitrine_vidro');
  assert.equal(normalizeVisualStyleId('glass'), 'vitrine_vidro');
  assert.equal(normalizeVisualStyleId('museu'), 'museu_galeria');
  assert.equal(normalizeVisualStyleId('brutal'), 'neo_brutal');
  assert.equal(normalizeVisualStyleId('crt'), 'arcade_crt');
  assert.equal(normalizeVisualStyleId('moleskine'), 'caderno_colecionador');
  assert.equal(normalizeVisualStyleId('gondola'), 'etiqueta_mercado');
  assert.equal(normalizeVisualStyleId('aluminio'), 'metal_escovado');
  assert.equal(normalizeVisualStyleId('polaroid'), 'polaroid_retro');
  assert.equal(normalizeVisualStyleId('linear'), 'soft_craft');
  assert.equal(normalizeVisualStyleId('kindle'), 'e_ink');
  assert.equal(normalizeVisualStyleId('inexistente'), DEFAULT_VISUAL_STYLE_ID);

  assert.equal(getContrastingTextColor('#FFFFFF'), '#09090B');
  assert.equal(getContrastingTextColor('#000000'), '#FFFFFF');
  assert.equal(getContrastingTextColor('#FACC15'), '#09090B');
  assert.equal(getContrastingTextColor('#1E293B'), '#FFFFFF');

  const darkBase = getKatalogoTheme('dark');
  const lightBase = getKatalogoTheme('light');

  assert.equal(resolveStyledThemeColors(darkBase, 'e_ink').background, '#000000');
  assert.equal(resolveStyledThemeColors(lightBase, 'e_ink').background, '#FAF9F5');
  assert.equal(resolveStyledThemeColors(lightBase, 'caderno_colecionador').background, '#EFE7D4');
  assert.equal(resolveStyledThemeColors(darkBase, 'museu_galeria').background, '#0E0E10');
  assert.equal(resolveStyledThemeColors(darkBase, 'arcade_crt').background, '#040A08');
  assert.equal(resolveStyledThemeColors(darkBase, 'metal_escovado').background, '#0D1014');

  const eInkTokens = resolveVisualStyleTokens(
    darkBase,
    resolveStyledThemeColors(darkBase, 'e_ink'),
    'e_ink'
  );
  assert.equal(eInkTokens.gradient.topOrbOpacity, 0);
  assert.equal(eInkTokens.gradient.bottomOrbOpacity, 0);
  assert.equal(eInkTokens.gradient.webCssBackground, 'none');

  const eInkLightTokens = resolveVisualStyleTokens(
    lightBase,
    resolveStyledThemeColors(lightBase, 'e_ink'),
    'e_ink'
  );
  assert.equal(eInkLightTokens.gradient.webCssBackground, 'none');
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

test('AtmosphericBackground e CustomBottomTabBar renderizam em Web e Android sem círculos sobrepostos', async () => {
  const webBg = await renderWithProviders(<AtmosphericBackground />, { platform: 'web' });
  assert.ok(webBg.getByTestId('atmospheric-background'));
  await cleanup();

  const androidBgRender = await renderWithProviders(<AtmosphericBackground />, { platform: 'android' });
  const androidBg = androidBgRender.getByTestId('atmospheric-background');
  assert.ok(androidBg);
  assert.equal(
    androidBg.children.length,
    0,
    'Android não deve renderizar Views circulares sobrepostas dentro de AtmosphericBackground'
  );
  const bgStyle = (androidBg as any).style || {};
  const bgImage = String(bgStyle.backgroundImage || '');
  assert.ok(
    bgImage.includes('radial-gradient') && bgImage.includes('linear-gradient'),
    `Android backgroundImage deve combinar radial-gradient e linear-gradient (recebido: "${bgImage}")`
  );
  assert.ok(
    !bgImage.includes('transparent'),
    `backgroundImage não deve usar keyword transparent para evitar banding escuro (${bgImage})`
  );
  assert.ok(
    /rgba\(\d+,\s*\d+,\s*\d+,\s*0\)/.test(bgImage),
    `backgroundImage deve finalizar stops radiais em rgba(r, g, b, 0) (${bgImage})`
  );
  const darkBase = getKatalogoTheme('dark');
  const sampleTokens = resolveVisualStyleTokens(
    darkBase,
    resolveStyledThemeColors(darkBase, 'vitrine_vidro'),
    'vitrine_vidro'
  );
  assert.ok(
    !sampleTokens.gradient.webCssBackground.includes('transparent'),
    `token webCssBackground não deve usar transparent (${sampleTokens.gradient.webCssBackground})`
  );
  assert.ok(
    /rgba\(\d+,\d+,\d+,0\)/.test(sampleTokens.gradient.webCssBackground),
    `token webCssBackground deve finalizar stops radiais em rgba(r,g,b,0) sem espaços (${sampleTokens.gradient.webCssBackground})`
  );
  await cleanup();

  await AsyncStorage.setItem(VISUAL_STYLE_STORAGE_KEY, 'e_ink');
  const eInkAndroidRender = await renderWithProviders(<AtmosphericBackground />, { platform: 'android' });
  const eInkAndroidBg = eInkAndroidRender.getByTestId('atmospheric-background');
  assert.equal(eInkAndroidBg.children.length, 0);
  const eInkBgImage = String(((eInkAndroidBg as any).style || {}).backgroundImage || '');
  assert.equal(eInkBgImage, '', 'Estilo e_ink no Android deve limpar backgroundImage para fundo sólido puro');
  await cleanup();

  await AsyncStorage.setItem(VISUAL_STYLE_STORAGE_KEY, 'arcade_crt');
  const navigated: string[] = [];
  const emitted: Array<{ type: string; target?: string }> = [];
  const routes = [
    { key: 'r1', name: 'index' },
    { key: 'r2', name: 'check-add' },
    { key: 'r3', name: 'collections' },
    { key: 'r4', name: 'settings' },
  ];
  const bar = await renderWithProviders(
    <CustomBottomTabBar
      state={{ index: 0, routes }}
      emitter={{
        emit: (ev: any) => {
          emitted.push(ev);
          return { defaultPrevented: false };
        },
      }}
      navigateToTab={(routeKey: string) => navigated.push(`key:${routeKey}`)}
    />,
    { platform: 'web' }
  );
  assert.ok(bar.getByTestId('custom-bottom-tab-bar'));
  assert.ok(bar.getByText('[PRATELEIRA]'));
  await bar.firePress(bar.getByTestId('tab-button-settings'));
  assert.deepEqual(navigated, ['key:r4']);
  assert.equal(emitted[0]?.type, 'tabPress');
  assert.equal(emitted[0]?.target, 'r4');
  await cleanup();

  const fallbackNavigated: string[] = [];
  const barFallback = await renderWithProviders(
    <CustomBottomTabBar
      state={{ index: 0, routes }}
      navigation={{
        emit: () => ({ defaultPrevented: false }),
        navigate: (name: string) => fallbackNavigated.push(name),
      }}
    />,
    { platform: 'android' }
  );
  await barFallback.firePress(barFallback.getByTestId('tab-button-collections'));
  assert.deepEqual(fallbackNavigated, ['collections']);
});

test('SettingsScreen exibe os 7 temas + 10 estilos gráficos e persiste tudo no AsyncStorage', async () => {
  const screen = await renderWithProviders(<SettingsScreen />);

  for (const preset of THEME_PRESETS) {
    assert.ok(
      screen.getByTestId(`theme-preset-${preset.id}`),
      `Preset ${preset.id} deve estar visível no seletor`
    );
  }

  assert.ok(screen.getByTestId('visual-style-switcher'));
  for (const styleId of VISUAL_STYLE_ORDER) {
    assert.ok(
      screen.getByTestId(`visual-style-option-${styleId}`),
      `Estilo gráfico ${styleId} deve estar visível no seletor`
    );
  }

  assert.ok(screen.getByText('Escuro Vitrine'));

  await screen.firePress(screen.getByTestId('theme-preset-purple_neon'));
  assert.ok(screen.getByText('Roxo Neon (Escuro)'));

  await screen.firePress(screen.getByTestId('theme-mode-light'));
  assert.ok(screen.getByText('Roxo Neon (Claro)'));

  await screen.firePress(screen.getByTestId('theme-preset-cyber_neon'));
  assert.ok(screen.getByText('Neon Arcade (Claro)'));

  await screen.firePress(screen.getByTestId('visual-style-option-neo_brutal'));

  const savedPreset = await AsyncStorage.getItem(THEME_PRESET_STORAGE_KEY);
  const savedMode = await AsyncStorage.getItem(THEME_STORAGE_KEY);
  const savedStyle = await AsyncStorage.getItem(VISUAL_STYLE_STORAGE_KEY);
  assert.equal(savedPreset, 'cyber_neon');
  assert.equal(savedMode, 'light');
  assert.equal(savedStyle, 'neo_brutal');

  await cleanup();

  await AsyncStorage.setItem(THEME_PRESET_STORAGE_KEY, 'sunset_amber');
  await AsyncStorage.setItem(THEME_STORAGE_KEY, 'light');
  await AsyncStorage.setItem(VISUAL_STYLE_STORAGE_KEY, 'polaroid_retro');
  const restored = await renderWithProviders(<SettingsScreen />);
  assert.ok(restored.getByText('Âmbar Retrô (Claro)'));
  assert.ok(restored.getByText('Polaroid'));

  await restored.firePress(restored.getByTestId('theme-mode-dark'));
  assert.ok(restored.getByText('Âmbar Retrô (Escuro)'));
});

test('ShelfScreen abre o modal de aparência/estilos, troca o estilo gráfico e fecha', async () => {
  const shelf = await renderWithProviders(<ShelfScreen />);
  assert.ok(shelf.getByTestId('open-appearance-modal-btn'));
  assert.equal(shelf.queryByTestId('theme-appearance-modal'), null);

  await shelf.firePress(shelf.getByTestId('open-appearance-modal-btn'));
  assert.ok(shelf.getByTestId('theme-appearance-modal'));
  await shelf.firePress(shelf.getByTestId('visual-style-option-arcade_crt'));
  assert.equal(await AsyncStorage.getItem(VISUAL_STYLE_STORAGE_KEY), 'arcade_crt');

  await shelf.firePress(shelf.getByTestId('theme-appearance-modal-close'));
  assert.equal(shelf.queryByTestId('theme-appearance-modal'), null);
});
