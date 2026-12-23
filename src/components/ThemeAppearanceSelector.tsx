import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getVisualSurfaceStyle,
  resolveStyledThemeColors,
  resolveVisualStyleTokens,
  ThemeMode,
  useTheme,
  VisualStyleDefinition,
} from '../theme';

const MODE_OPTIONS: Array<{ mode: ThemeMode; label: string; icon: string }> = [
  { mode: 'dark', label: 'Modo Escuro', icon: 'moon-outline' },
  { mode: 'light', label: 'Modo Claro', icon: 'sunny-outline' },
];

export interface ThemeAppearanceSelectorProps {
  /** Oculta a moldura externa quando renderizado dentro de um modal */
  embedded?: boolean;
}

export function ThemeAppearanceSelector({ embedded = false }: ThemeAppearanceSelectorProps) {
  const {
    theme,
    themeMode,
    themePresetId,
    availablePresets,
    visualStyleId,
    visualStyle,
    availableVisualStyles,
    colors,
    tokens,
    isDark,
    setThemeMode,
    setThemePreset,
    setVisualStyleId,
  } = useTheme();

  const surfaceBoxStyle = embedded ? undefined : getVisualSurfaceStyle(visualStyle, colors, isDark, 'box');

  const renderStyleMiniPreview = (styleDef: VisualStyleDefinition) => {
    const previewColors = resolveStyledThemeColors(theme, styleDef.id);
    const previewTokens = resolveVisualStyleTokens(theme, previewColors, styleDef.id);
    const isNeo = styleDef.id === 'neo_brutal';
    const isCrt = styleDef.id === 'arcade_crt';
    const isPolaroid = styleDef.id === 'polaroid_retro';
    const isFloating = previewTokens.flags.useFloatingTabBar;
    const isInkBar = previewTokens.flags.useInkSectionBars && !isCrt && !isNeo;
    const isGrid = styleDef.id === 'caderno_colecionador';
    const isStripes = styleDef.id === 'metal_escovado';

    return (
      <View
        style={[
          styles.stylePreviewBox,
          {
            backgroundColor: previewColors.background,
            borderColor:
              isNeo || styleDef.id === 'e_ink'
                ? previewTokens.surfaces.borderStrong
                : previewColors.border,
            borderRadius: Math.min(previewTokens.radii.card, 12),
            borderWidth: previewTokens.surfaces.borderWidth > 1.5 ? 2 : 1,
            borderStyle: previewTokens.surfaces.borderStyle,
          },
          isGrid && Platform.OS === 'web'
            ? ({
                backgroundImage: isDark
                  ? 'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)'
                  : 'linear-gradient(rgba(60,48,32,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(60,48,32,0.10) 1px, transparent 1px)',
                backgroundSize: '8px 8px',
              } as any)
            : null,
          isStripes && Platform.OS === 'web'
            ? ({
                backgroundImage: isDark
                  ? 'repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 5px)'
                  : 'repeating-linear-gradient(135deg, rgba(15,23,42,0.06) 0px, rgba(15,23,42,0.06) 1px, transparent 1px, transparent 5px)',
              } as any)
            : null,
          isCrt && Platform.OS === 'web'
            ? ({
                backgroundImage:
                  'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 3px)',
              } as any)
            : null,
        ]}
      >
        {/* Faixa superior / header de assinatura */}
        <View
          style={[
            styles.stylePreviewTopBar,
            {
              backgroundColor: isInkBar
                ? previewTokens.surfaces.inkBarBg
                : isNeo
                ? previewColors.primary
                : previewColors.surface,
              borderRadius: Math.min(previewTokens.radii.badge, 4),
              borderColor: isNeo ? previewTokens.surfaces.borderStrong : 'transparent',
              borderWidth: isNeo ? 1 : 0,
            },
          ]}
        >
          <View
            style={[
              styles.stylePreviewAccentDot,
              {
                backgroundColor: isNeo
                  ? previewTokens.surfaces.onPrimary
                  : previewColors.primary,
                borderRadius: isCrt || isInkBar ? 0 : 999,
              },
            ]}
          />
          <View
            style={[
              styles.stylePreviewTitleLine,
              {
                backgroundColor: isInkBar
                  ? previewTokens.surfaces.inkBarText
                  : isNeo
                  ? previewTokens.surfaces.onPrimary
                  : previewColors.textSecondary,
                opacity: 0.72,
              },
            ]}
          />
        </View>

        {/* Mini cards demonstrando a geometria do estilo */}
        <View style={styles.stylePreviewCardsRow}>
          {[0, 1].map((idx) => (
            <View
              key={idx}
              style={[
                styles.stylePreviewMiniCard,
                {
                  backgroundColor: previewTokens.surfaces.cardBg,
                  borderColor:
                    isNeo || styleDef.id === 'e_ink'
                      ? previewTokens.surfaces.borderStrong
                      : previewColors.border,
                  borderRadius: Math.min(previewTokens.radii.cardCompact, 8),
                  borderWidth: isNeo ? 1.5 : 1,
                  borderStyle: previewTokens.surfaces.borderStyle,
                  padding: isPolaroid ? 3 : 2,
                },
                isPolaroid ? { paddingBottom: 6 } : null,
                isNeo && previewTokens.surfaces.hardShadowColor
                  ? Platform.OS === 'web'
                    ? ({ boxShadow: `2px 2px 0px ${previewTokens.surfaces.hardShadowColor}` } as any)
                    : {
                        shadowColor: previewTokens.surfaces.hardShadowColor,
                        shadowOffset: { width: 2, height: 2 },
                        shadowOpacity: 1,
                        shadowRadius: 0,
                        elevation: 2,
                      }
                  : null,
              ]}
            >
              <View
                style={[
                  styles.stylePreviewThumb,
                  {
                    backgroundColor:
                      idx === 0 ? previewColors.primarySoft : previewColors.accentSoft,
                    borderRadius: Math.max(0, Math.min(previewTokens.radii.badge, 4)),
                  },
                ]}
              />
            </View>
          ))}
        </View>

        {/* Indicador da barra inferior flutuante ou encostada */}
        <View style={styles.stylePreviewBottomRow}>
          <View
            style={[
              styles.stylePreviewTabBar,
              {
                backgroundColor: previewTokens.surfaces.tabBarBg,
                borderColor: previewColors.border,
                borderRadius: isFloating ? 999 : 0,
                width: isFloating ? '72%' : '100%',
                borderWidth: isFloating ? 1 : 0,
                borderTopWidth: 1,
              },
            ]}
          />
        </View>
      </View>
    );
  };

  return (
    <View
      testID="theme-appearance-selector"
      style={[
        embedded ? styles.embeddedBox : styles.box,
        surfaceBoxStyle,
      ]}
    >
      <View style={styles.headerBlock}>
        <Text
          style={[
            styles.boxTitle,
            { color: colors.text, fontFamily: visualStyle.fonts.display },
          ]}
        >
          Aparência & Visuais
        </Text>
        <View style={styles.activeSummaryRow}>
          <Text style={[styles.currentLabel, { color: colors.primary }]}>{theme.name}</Text>
          <View
            style={[
              styles.styleSummaryPill,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                borderRadius: visualStyle.radii.badge,
              },
            ]}
          >
            <Text
              style={[
                styles.styleSummaryPillText,
                { color: colors.primary, fontFamily: visualStyle.fonts.mono },
              ]}
            >
              {visualStyle.definition.shortName}
            </Text>
          </View>
        </View>
        <Text style={[styles.metaNote, { color: colors.textMuted }]}>{theme.description}</Text>
      </View>

      {/* Controle Claro / Escuro para qualquer tema e estilo */}
      <View
        style={[
          styles.modeSegmentWrap,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
            borderRadius: tokens.buttonRadius,
            borderStyle: visualStyle.surfaces.borderStyle,
          },
        ]}
      >
        {MODE_OPTIONS.map((opt) => {
          const active = themeMode === opt.mode;
          return (
            <TouchableOpacity
              key={opt.mode}
              testID={`theme-mode-${opt.mode}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setThemeMode(opt.mode)}
              style={[
                styles.modeSegmentBtn,
                {
                  borderRadius: Math.max(0, tokens.buttonRadius - 2),
                  backgroundColor: active ? colors.primarySoft : 'transparent',
                  borderColor: active ? colors.primary : 'transparent',
                },
              ]}
            >
              <Ionicons
                name={opt.icon as any}
                size={15}
                color={active ? colors.primary : colors.textSecondary}
              />
              <Text
                style={[
                  styles.modeSegmentText,
                  { color: active ? colors.primary : colors.textSecondary },
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Seção 1: Cores do Tema (grade 2 colunas) */}
      <View style={styles.sectionBlock}>
        <Text
          style={[
            styles.sectionLabel,
            { color: colors.textMuted, fontFamily: visualStyle.fonts.mono },
          ]}
        >
          Cor do Tema ({availablePresets.length})
        </Text>
        <View style={styles.grid}>
          {availablePresets.map((preset) => {
            const active = preset.id === themePresetId;
            const activePreview = preset.modes[themeMode].colors;
            const oppositeMode: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
            const oppositePreview = preset.modes[oppositeMode].colors;

            return (
              <TouchableOpacity
                key={preset.id}
                testID={`theme-preset-${preset.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setThemePreset(preset.id)}
                style={[
                  styles.gridCard,
                  {
                    backgroundColor: active ? colors.primarySoft : visualStyle.surfaces.cardElevatedBg,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: visualStyle.radii.cardCompact,
                    borderWidth: active
                      ? Math.max(1.5, visualStyle.surfaces.borderWidth)
                      : visualStyle.surfaces.borderWidth,
                    borderStyle: visualStyle.surfaces.borderStyle,
                  },
                ]}
              >
                <View style={styles.previewWrap}>
                  <View
                    style={[
                      styles.previewCanvas,
                      {
                        backgroundColor: activePreview.background,
                        borderColor: activePreview.border,
                        borderRadius: Math.max(0, Math.min(visualStyle.radii.cardCompact, 8)),
                      },
                    ]}
                  >
                    <View style={styles.previewTopRow}>
                      <View
                        style={[
                          styles.previewBar,
                          { backgroundColor: activePreview.surface },
                        ]}
                      >
                        <View
                          style={[
                            styles.previewPill,
                            {
                              backgroundColor: activePreview.primary,
                              borderRadius: visualStyle.radii.chip,
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.previewDot,
                            { backgroundColor: activePreview.accent },
                          ]}
                        />
                      </View>

                      <View style={styles.dualModeBadge}>
                        <View
                          style={[
                            styles.miniSwatch,
                            {
                              backgroundColor: oppositePreview.background,
                              borderColor: oppositePreview.primary,
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.miniSwatch,
                            {
                              backgroundColor: oppositePreview.primary,
                              borderColor: oppositePreview.border,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <View style={styles.previewCardRow}>
                      <View
                        style={[
                          styles.previewMiniCard,
                          {
                            backgroundColor: activePreview.surface,
                            borderColor: activePreview.border,
                            borderRadius: Math.max(0, Math.min(visualStyle.radii.badge, 5)),
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.previewMiniCard,
                          {
                            backgroundColor: activePreview.surfaceElevated,
                            borderColor: activePreview.border,
                            borderRadius: Math.max(0, Math.min(visualStyle.radii.badge, 5)),
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {active ? (
                    <View
                      style={[
                        styles.activeBadgeOverlay,
                        {
                          backgroundColor: colors.primary,
                          borderRadius: visualStyle.radii.badge,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.activeBadgeText,
                          { color: visualStyle.surfaces.onPrimary },
                        ]}
                      >
                        Ativo
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.cardMetaHeader}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons
                      name={preset.icon as any}
                      size={14}
                      color={active ? colors.primary : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.cardName,
                        {
                          color: active ? colors.primary : colors.text,
                          fontFamily: visualStyle.fonts.display,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {preset.name}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.cardDesc, { color: colors.textMuted }]} numberOfLines={2}>
                  {preset.description}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Seção 2: Estilo da Interface (10 estilos gráficos — grade 2 colunas estilo OrdoCompanion) */}
      <View style={styles.sectionBlock} testID="visual-style-switcher">
        <View style={styles.sectionHeaderRow}>
          <Text
            style={[
              styles.sectionLabel,
              { color: colors.textMuted, fontFamily: visualStyle.fonts.mono },
            ]}
          >
            Estilo da Interface ({availableVisualStyles.length})
          </Text>
          <Text
            style={[
              styles.comboCountText,
              { color: colors.textMuted, fontFamily: visualStyle.fonts.mono },
            ]}
          >
            {availableVisualStyles.length * availablePresets.length * 2} combinações
          </Text>
        </View>

        <View style={styles.grid}>
          {availableVisualStyles.map((styleDef) => {
            const isActive = styleDef.id === visualStyleId;
            return (
              <TouchableOpacity
                key={styleDef.id}
                testID={`visual-style-option-${styleDef.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`Estilo visual ${styleDef.name}`}
                onPress={() => setVisualStyleId(styleDef.id)}
                activeOpacity={0.82}
                style={[
                  styles.gridCard,
                  {
                    backgroundColor: isActive
                      ? colors.primarySoft
                      : visualStyle.surfaces.cardElevatedBg,
                    borderColor: isActive ? colors.primary : colors.border,
                    borderRadius: visualStyle.radii.cardCompact,
                    borderWidth: isActive
                      ? Math.max(1.5, visualStyle.surfaces.borderWidth)
                      : visualStyle.surfaces.borderWidth,
                    borderStyle: visualStyle.surfaces.borderStyle,
                  },
                ]}
              >
                <View style={styles.previewWrap}>
                  {renderStyleMiniPreview(styleDef)}
                  {isActive ? (
                    <View
                      style={[
                        styles.activeBadgeOverlay,
                        {
                          backgroundColor: colors.primary,
                          borderRadius: visualStyle.radii.badge,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.activeBadgeText,
                          { color: visualStyle.surfaces.onPrimary },
                        ]}
                      >
                        Ativo
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.cardMetaHeader}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons
                      name={styleDef.icon as any}
                      size={14}
                      color={isActive ? colors.primary : colors.textSecondary}
                    />
                    <View
                      style={[
                        styles.styleBadge,
                        {
                          borderColor: isActive ? colors.primary : colors.border,
                          backgroundColor: isActive ? colors.surface : colors.surfaceMuted,
                          borderRadius: visualStyle.radii.badge,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.styleBadgeText,
                          {
                            color: isActive ? colors.primary : colors.textMuted,
                            fontFamily: visualStyle.fonts.mono,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {styleDef.badge}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text
                  style={[
                    styles.cardName,
                    {
                      color: isActive ? colors.primary : colors.text,
                      fontFamily: visualStyle.fonts.display,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {styleDef.shortName}
                </Text>
                <Text style={[styles.cardDesc, { color: colors.textMuted }]} numberOfLines={2}>
                  {styleDef.subtitle}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View
        style={[
          styles.footerNote,
          {
            backgroundColor: colors.surfaceMuted,
            borderRadius: visualStyle.radii.cardCompact,
          },
        ]}
      >
        <Ionicons name="sparkles-outline" size={14} color={colors.primary} />
        <Text style={[styles.footerNoteText, { color: colors.textMuted }]}>
          Todos os {availableVisualStyles.length} estilos gráficos combinam livremente com os{' '}
          {availablePresets.length} temas (Escuro/Claro) e são salvos automaticamente neste aparelho.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: 14,
    gap: 14,
  },
  embeddedBox: {
    gap: 14,
  },
  headerBlock: {
    gap: 4,
  },
  boxTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  activeSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  currentLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  styleSummaryPill: {
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  styleSummaryPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  metaNote: {
    fontSize: 12,
    lineHeight: 17,
  },
  modeSegmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 4,
    gap: 6,
  },
  modeSegmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  modeSegmentText: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  comboCountText: {
    fontSize: 10,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridCard: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 142,
    padding: 9,
    gap: 6,
  },
  previewCanvas: {
    borderWidth: 1,
    padding: 7,
    gap: 6,
  },
  previewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  previewBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
  },
  previewPill: {
    width: 24,
    height: 7,
  },
  previewDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  dualModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  miniSwatch: {
    width: 10,
    height: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  previewCardRow: {
    flexDirection: 'row',
    gap: 5,
  },
  previewMiniCard: {
    flex: 1,
    height: 16,
    borderWidth: 1,
  },
  stylePreviewBox: {
    padding: 6,
    gap: 5,
    overflow: 'hidden',
  },
  stylePreviewTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  stylePreviewAccentDot: {
    width: 6,
    height: 6,
  },
  stylePreviewTitleLine: {
    width: 30,
    height: 4,
    borderRadius: 2,
  },
  stylePreviewCardsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  stylePreviewMiniCard: {
    flex: 1,
    height: 22,
    justifyContent: 'center',
  },
  stylePreviewThumb: {
    flex: 1,
  },
  stylePreviewBottomRow: {
    alignItems: 'center',
    paddingTop: 1,
  },
  stylePreviewTabBar: {
    height: 5,
  },
  cardMetaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
  },
  cardTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  cardName: {
    fontSize: 12.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  styleBadge: {
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    flexShrink: 1,
  },
  styleBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  previewWrap: {
    position: 'relative',
  },
  activeBadgeOverlay: {
    position: 'absolute',
    top: 4,
    right: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  activeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  activeBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  cardDesc: {
    fontSize: 10.5,
    lineHeight: 14,
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
  },
  footerNoteText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
  },
});
