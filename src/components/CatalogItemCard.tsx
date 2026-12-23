import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaDisplayUri } from '../services/media/ImageStorageService';
import { getVisualSurfaceStyle, useTheme } from '../theme';
import { CatalogItem, CollectionTemplate, ItemStatus } from '../types/collection';

export const STATUS_LABELS: Record<ItemStatus, string> = {
  in_collection: 'Na Coleção',
  wishlist: 'Procurando',
  duplicate_trade: 'Repetida p/ Troca',
};

interface CatalogItemCardProps {
  item: CatalogItem;
  template: CollectionTemplate;
  onPress?: () => void;
  onLongPress?: () => void;
  compact?: boolean;
  layout?: 'grid' | 'list';
  selectionMode?: boolean;
  selected?: boolean;
  testID?: string;
}

function CatalogItemCardBase({
  item,
  template,
  onPress,
  onLongPress,
  compact = false,
  layout = 'grid',
  selectionMode = false,
  selected = false,
  testID,
}: CatalogItemCardProps) {
  const { colors, isDark, visualStyle } = useTheme();
  const [thumbUri, setThumbUri] = useState<string>(item.media[0]?.thumbnailUri || item.media[0]?.uri || '');

  useEffect(() => {
    let active = true;
    const primaryAsset = item.media[0];
    if (!primaryAsset) {
      setThumbUri('');
      return;
    }
    resolveMediaDisplayUri(primaryAsset, true)
      .then((resolved) => {
        if (active && resolved) setThumbUri(resolved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [item.media]);

  const statusColor =
    item.status === 'in_collection'
      ? colors.success
      : item.status === 'wishlist'
      ? colors.warning
      : colors.info;
  const statusBg =
    item.status === 'in_collection'
      ? colors.successSoft
      : item.status === 'wishlist'
      ? colors.warningSoft
      : colors.infoSoft;

  const isBracket = visualStyle.flags.useBracketMeta;
  const isPolaroid = visualStyle.flags.usePhotoFrame;
  const isCompact = visualStyle.flags.useCompactDensity;
  const surfaceStyle = getVisualSurfaceStyle(visualStyle, colors, isDark, 'card');

  const rawStatusLabel = STATUS_LABELS[item.status];
  const displayStatusLabel = isBracket ? `[${rawStatusLabel}]` : rawStatusLabel;

  const volume = item.customFields.volumeMl;
  const displayVolume = volume ? (isBracket ? `[${String(volume)} mL]` : `${String(volume)} mL`) : '';

  const subtitleParts: string[] = [];
  for (const key of template.subtitleFieldKeys) {
    const val = item.customFields[key];
    if (val === undefined || val === null || val === '') continue;
    if (key === 'volumeMl') continue;
    subtitleParts.push(Array.isArray(val) ? val.join(', ') : String(val));
  }

  if (layout === 'list') {
    return (
      <TouchableOpacity
        testID={testID}
        activeOpacity={0.82}
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={!onPress && !onLongPress}
        style={[
          styles.listCard,
          surfaceStyle,
          isCompact && styles.listCardCompact,
          selected && {
            backgroundColor: colors.primarySoft,
            borderColor: colors.primary,
            borderWidth: Math.max(2, visualStyle.surfaces.borderWidth),
          },
        ]}
      >
        {selectionMode ? (
          <View
            style={[
              styles.selectionBadgeList,
              {
                backgroundColor: selected ? colors.primary : colors.surfaceElevated,
                borderColor: selected ? colors.primary : colors.border,
              },
            ]}
          >
            <Ionicons
              name={selected ? 'checkmark' : 'ellipse-outline'}
              size={14}
              color={selected ? visualStyle.surfaces.onPrimary : colors.textMuted}
            />
          </View>
        ) : null}

        <View
          style={[
            styles.listThumbWrap,
            {
              backgroundColor: colors.surfaceElevated,
              borderRadius: Math.max(0, Math.min(visualStyle.radii.cardCompact, 10)),
            },
            isPolaroid && {
              borderWidth: 1,
              borderColor: visualStyle.surfaces.borderStrong,
              padding: 3,
              paddingBottom: 6,
            },
          ]}
        >
          {thumbUri ? (
            <Image source={{ uri: thumbUri }} style={styles.image} resizeMode="contain" />
          ) : (
            <Ionicons name={template.icon as any} size={22} color={colors.textMuted} />
          )}
        </View>

        <View style={styles.listBody}>
          <View style={styles.listTopRow}>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: statusBg,
                  borderRadius: visualStyle.radii.badge,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  { color: statusColor, fontFamily: visualStyle.fonts.mono },
                ]}
                numberOfLines={1}
              >
                {displayStatusLabel}
              </Text>
            </View>
            {displayVolume ? (
              <Text
                style={[
                  styles.listVolume,
                  { color: colors.primary, fontFamily: visualStyle.fonts.mono },
                ]}
              >
                {displayVolume}
              </Text>
            ) : null}
            {item.acquisition?.notaPessoal ? (
              <View style={styles.ratingRowInline}>
                <Ionicons name="star" size={11} color={colors.accent} />
                <Text
                  style={[
                    styles.ratingText,
                    { color: colors.textSecondary, fontFamily: visualStyle.fonts.mono },
                  ]}
                >
                  {item.acquisition.notaPessoal}
                </Text>
              </View>
            ) : null}
          </View>

          <Text
            style={[
              styles.title,
              { color: colors.text, fontFamily: visualStyle.fonts.display },
            ]}
            numberOfLines={1}
          >
            {item.displayTitle}
          </Text>

          {subtitleParts.length > 0 ? (
            <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
              {subtitleParts.join(' • ')}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.82}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={[
        styles.card,
        compact && styles.cardCompact,
        surfaceStyle,
        isPolaroid && styles.polaroidCard,
        selected && {
          backgroundColor: colors.primarySoft,
          borderColor: colors.primary,
          borderWidth: Math.max(2, visualStyle.surfaces.borderWidth),
        },
      ]}
    >
      <View
        style={[
          styles.mediaWrap,
          compact && styles.mediaWrapCompact,
          { backgroundColor: colors.surfaceElevated },
          isPolaroid && [
            styles.polaroidMediaFrame,
            {
              borderColor: colors.border,
              borderRadius: Math.max(2, visualStyle.radii.cardCompact - 2),
            },
          ],
        ]}
      >
        {thumbUri ? (
          <Image source={{ uri: thumbUri }} style={styles.image} resizeMode="contain" />
        ) : (
          <View style={styles.placeholderWrap}>
            <Ionicons name={template.icon as any} size={compact ? 28 : 36} color={colors.textMuted} />
            <Text
              style={[
                styles.placeholderLabel,
                { color: colors.textMuted, fontFamily: visualStyle.fonts.mono },
              ]}
            >
              Sem foto
            </Text>
          </View>
        )}

        {selectionMode ? (
          <View
            style={[
              styles.selectionBadgeGrid,
              {
                backgroundColor: selected ? colors.primary : 'rgba(15, 23, 42, 0.72)',
                borderColor: selected ? colors.primary : '#E2E8F0',
              },
            ]}
          >
            <Ionicons
              name={selected ? 'checkmark' : 'ellipse-outline'}
              size={14}
              color={selected ? visualStyle.surfaces.onPrimary : '#F8FAFC'}
            />
          </View>
        ) : null}

        {displayVolume ? (
          <View
            style={[
              styles.volumeBadge,
              {
                backgroundColor: colors.background,
                borderColor: visualStyle.flags.useDashedBorders ? colors.primary : colors.border,
                borderWidth: visualStyle.id === 'e_ink' || visualStyle.flags.useDashedBorders ? 1 : 0,
                borderStyle: visualStyle.surfaces.borderStyle,
                borderRadius: visualStyle.radii.badge,
              },
            ]}
          >
            <Text
              style={[
                styles.volumeText,
                { color: colors.primary, fontFamily: visualStyle.fonts.mono },
              ]}
            >
              {displayVolume}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.body,
          isCompact && styles.bodyCompact,
          isPolaroid && styles.polaroidBody,
        ]}
      >
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: statusBg,
              borderRadius: visualStyle.radii.badge,
            },
          ]}
        >
          <Text
            style={[
              styles.statusText,
              { color: statusColor, fontFamily: visualStyle.fonts.mono },
            ]}
            numberOfLines={1}
          >
            {displayStatusLabel}
          </Text>
        </View>

        <Text
          style={[
            styles.title,
            isCompact && styles.titleCompact,
            { color: colors.text, fontFamily: visualStyle.fonts.display },
          ]}
          numberOfLines={2}
        >
          {item.displayTitle}
        </Text>

        {subtitleParts.length > 0 ? (
          <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={2}>
            {subtitleParts.join(' • ')}
          </Text>
        ) : null}

        {item.acquisition?.notaPessoal ? (
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={12} color={colors.accent} />
            <Text
              style={[
                styles.ratingText,
                { color: colors.textSecondary, fontFamily: visualStyle.fonts.mono },
              ]}
            >
              {item.acquisition.notaPessoal}/5
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export const CatalogItemCard = React.memo(CatalogItemCardBase);

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  polaroidCard: {
    padding: 7,
    paddingBottom: 12,
  },
  cardCompact: {
    width: 170,
  },
  mediaWrap: {
    aspectRatio: 3 / 4,
    width: '100%',
    padding: 4,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  polaroidMediaFrame: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  mediaWrapCompact: {
    height: 150,
    aspectRatio: undefined,
    padding: 4,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  placeholderLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  volumeBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  volumeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  body: {
    padding: 10,
    gap: 5,
  },
  bodyCompact: {
    padding: 8,
    gap: 3,
  },
  polaroidBody: {
    paddingHorizontal: 4,
    paddingTop: 10,
    paddingBottom: 2,
    gap: 4,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  titleCompact: {
    fontSize: 13,
    lineHeight: 16,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    gap: 10,
    width: '100%',
  },
  listCardCompact: {
    padding: 6,
    gap: 8,
  },
  listThumbWrap: {
    width: 56,
    height: 74,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 2,
  },
  listBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  listTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  listVolume: {
    fontSize: 11,
    fontWeight: '800',
  },
  ratingRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  selectionBadgeGrid: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionBadgeList: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
