import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaDisplayUri } from '../services/media/ImageStorageService';
import { useTheme } from '../theme';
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
  compact?: boolean;
  testID?: string;
}

export function CatalogItemCard({
  item,
  template,
  onPress,
  compact = false,
  testID,
}: CatalogItemCardProps) {
  const { colors, tokens } = useTheme();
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

  const volume = item.customFields.volumeMl;
  const subtitleParts: string[] = [];
  for (const key of template.subtitleFieldKeys) {
    const val = item.customFields[key];
    if (val === undefined || val === null || val === '') continue;
    if (key === 'volumeMl') continue;
    subtitleParts.push(Array.isArray(val) ? val.join(', ') : String(val));
  }

  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.82}
      onPress={onPress}
      disabled={!onPress}
      style={[
        styles.card,
        compact && styles.cardCompact,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: tokens.cardRadius,
          borderWidth: tokens.borderWidth,
        },
      ]}
    >
      <View
        style={[
          styles.mediaWrap,
          compact && styles.mediaWrapCompact,
          { backgroundColor: colors.surfaceElevated },
        ]}
      >
        {thumbUri ? (
          <Image source={{ uri: thumbUri }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={styles.placeholderWrap}>
            <Ionicons name={template.icon as any} size={compact ? 28 : 36} color={colors.textMuted} />
            <Text style={[styles.placeholderLabel, { color: colors.textMuted }]}>Sem foto</Text>
          </View>
        )}

        {volume ? (
          <View style={[styles.volumeBadge, { backgroundColor: colors.background }]}>
            <Text style={[styles.volumeText, { color: colors.primary }]}>{String(volume)} mL</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
          <Text style={[styles.statusText, { color: statusColor }]} numberOfLines={1}>
            {STATUS_LABELS[item.status]}
          </Text>
        </View>

        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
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
            <Text style={[styles.ratingText, { color: colors.textSecondary }]}>
              {item.acquisition.notaPessoal}/5
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardCompact: {
    width: 170,
  },
  mediaWrap: {
    height: 150,
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaWrapCompact: {
    height: 108,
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
    fontSize: 11,
    fontWeight: '800',
  },
  body: {
    padding: 10,
    gap: 5,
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
});
