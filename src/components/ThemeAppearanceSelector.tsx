import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeMode, useTheme } from '../theme';

const MODE_OPTIONS: Array<{ mode: ThemeMode; label: string; icon: string }> = [
  { mode: 'dark', label: 'Modo Escuro', icon: 'moon-outline' },
  { mode: 'light', label: 'Modo Claro', icon: 'sunny-outline' },
];

export function ThemeAppearanceSelector() {
  const {
    theme,
    themeMode,
    themePresetId,
    availablePresets,
    colors,
    tokens,
    setThemeMode,
    setThemePreset,
  } = useTheme();

  return (
    <View
      testID="theme-appearance-selector"
      style={[
        styles.box,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: tokens.boxRadius,
          borderWidth: tokens.borderWidth,
        },
      ]}
    >
      <View style={styles.headerBlock}>
        <Text style={[styles.boxTitle, { color: colors.text }]}>Aparência & Visuais</Text>
        <Text style={[styles.currentLabel, { color: colors.primary }]}>{theme.name}</Text>
        <Text style={[styles.metaNote, { color: colors.textMuted }]}>{theme.description}</Text>
      </View>

      {/* Controle Claro / Escuro para qualquer visual */}
      <View
        style={[
          styles.modeSegmentWrap,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
            borderRadius: tokens.buttonRadius,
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
                  borderRadius: Math.max(4, tokens.buttonRadius - 2),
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

      {/* Galeria de Visuais (todos possuem versão Claro e Escuro) */}
      <View style={styles.presetsGrid}>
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
                styles.presetCard,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
                  borderColor: active ? colors.primary : colors.border,
                  borderRadius: preset.tokens.cardRadius,
                  borderWidth: active ? Math.max(1.5, tokens.borderWidth) : tokens.borderWidth,
                },
              ]}
            >
              {/* Prévia ao vivo do modo atual + indicadores do modo oposto */}
              <View
                style={[
                  styles.previewCanvas,
                  {
                    backgroundColor: activePreview.background,
                    borderColor: activePreview.border,
                    borderRadius: Math.max(6, preset.tokens.cardRadius - 4),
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
                          borderRadius: preset.tokens.chipRadius,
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
                        borderRadius: Math.max(4, preset.tokens.cardRadius - 6),
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.previewMiniCard,
                      {
                        backgroundColor: activePreview.surfaceElevated,
                        borderColor: activePreview.border,
                        borderRadius: Math.max(4, preset.tokens.cardRadius - 6),
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.presetMetaHeader}>
                <View style={styles.presetTitleRow}>
                  <Ionicons
                    name={preset.icon as any}
                    size={15}
                    color={active ? colors.primary : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.presetName,
                      { color: active ? colors.primary : colors.text },
                    ]}
                    numberOfLines={1}
                  >
                    {preset.name}
                  </Text>
                </View>
                {active ? (
                  <View style={[styles.activeBadge, { backgroundColor: colors.primary }]}>
                    <Text style={[styles.activeBadgeText, { color: colors.primaryText }]}>
                      Ativo
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.presetDesc, { color: colors.textMuted }]} numberOfLines={2}>
                {preset.description}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: 14,
    gap: 12,
  },
  headerBlock: {
    gap: 3,
  },
  boxTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  currentLabel: {
    fontSize: 13,
    fontWeight: '700',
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
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  presetCard: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 148,
    padding: 10,
    gap: 8,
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
  presetMetaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  presetTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  presetName: {
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  activeBadge: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  presetDesc: {
    fontSize: 11,
    lineHeight: 15,
  },
});
