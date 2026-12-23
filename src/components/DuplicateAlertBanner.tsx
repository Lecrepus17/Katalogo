import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { CollectionTemplate, DuplicateDetectionResult } from '../types/collection';
import { CatalogItemCard } from './CatalogItemCard';

interface DuplicateAlertBannerProps {
  report: DuplicateDetectionResult | null;
  template: CollectionTemplate;
  onSelectItem?: (itemId: string) => void;
}

export function DuplicateAlertBanner({
  report,
  template,
  onSelectItem,
}: DuplicateAlertBannerProps) {
  const { colors, tokens, visualStyle } = useTheme();
  if (!report) return null;

  const palette =
    report.verdict === 'exact_owned'
      ? { border: colors.danger, bg: colors.dangerSoft, titleColor: colors.danger }
      : report.verdict === 'wishlist_match'
      ? { border: colors.info, bg: colors.infoSoft, titleColor: colors.info }
      : report.verdict === 'similar_warning'
      ? { border: colors.warning, bg: colors.warningSoft, titleColor: colors.warning }
      : { border: colors.success, bg: colors.successSoft, titleColor: colors.success };

  return (
    <View
      testID="duplicate-alert-banner"
      style={[
        styles.container,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: tokens.boxRadius,
          borderWidth: tokens.borderWidth,
          borderStyle: visualStyle.surfaces.borderStyle,
        },
      ]}
    >
      <Text
        style={[
          styles.headline,
          { color: palette.titleColor, fontFamily: visualStyle.fonts.display },
        ]}
      >
        {report.headline}
      </Text>
      <Text style={[styles.subheadline, { color: colors.textSecondary }]}>
        {report.subheadline}
      </Text>

      {report.matches.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.matchesRow}
        >
          {report.matches.map((match) => (
            <View key={match.item.id} style={styles.matchCol}>
              <CatalogItemCard
                item={match.item}
                template={template}
                compact
                onPress={onSelectItem ? () => onSelectItem(match.item.id) : undefined}
              />
              <Text style={[styles.matchScore, { color: colors.text }]} numberOfLines={2}>
                {Math.round(match.score * 100)}% • {match.reasons[0] || 'Semelhante'}
              </Text>
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  headline: {
    fontSize: 15,
    fontWeight: '800',
  },
  subheadline: {
    fontSize: 13,
    lineHeight: 18,
  },
  matchesRow: {
    gap: 10,
    paddingTop: 4,
  },
  matchCol: {
    width: 170,
    gap: 4,
  },
  matchScore: {
    fontSize: 11,
    fontWeight: '600',
  },
});
