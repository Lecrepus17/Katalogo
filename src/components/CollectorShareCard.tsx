import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { CatalogItem, Collection, CollectionTemplate } from '../types/collection';
import { STATUS_LABELS } from './CatalogItemCard';

import {
  CardAspectRatio,
  CardStylePreset,
  resolveCardPalette,
} from '../services/cardImage/svgCardRenderer';

const KATALOGO_LOGO = require('../../assets/favicon.png');

interface CollectorShareCardProps {
  item: CatalogItem;
  collection: Collection;
  template: CollectionTemplate;
  resolvedPhotoUri?: string;
  onPressPhoto?: () => void;
  aspectRatio?: CardAspectRatio;
  cardStylePreset?: CardStylePreset;
  hidePrivateFields?: boolean;
}

/**
 * Card estilizado de alta legibilidade projetado para captura PNG via react-native-view-shot.
 */
export const CollectorShareCard = React.forwardRef<
  React.ComponentRef<typeof View>,
  CollectorShareCardProps
>(
  (
    {
      item,
      collection,
      template,
      resolvedPhotoUri,
      onPressPhoto,
      aspectRatio = '4:5',
      cardStylePreset = 'current',
      hidePrivateFields = true,
    },
    ref
  ) => {
    const { colors, tokens, visualStyle } = useTheme();
    const uri = resolvedPhotoUri || item.media[0]?.uri || item.media[0]?.thumbnailUri;
    const baseAccent =
      cardStylePreset === 'current'
        ? colors.primary || collection.accentColor || template.accentColor
        : collection.accentColor || template.accentColor || colors.primary;
    const palette = resolveCardPalette(cardStylePreset, {
      background: colors.background,
      surface: colors.surface,
      border: colors.border,
      text: colors.text,
      muted: colors.textMuted,
      accent: baseAccent,
    });
    const accent = palette.accent;
    const photoAspect = aspectRatio === '1:1' ? 1 : aspectRatio === '9:16' ? 3 / 4.6 : 3 / 4;

    return (
      <View
        ref={ref}
        collapsable={false}
        style={[
          styles.card,
          {
            backgroundColor: palette.background,
            borderColor: accent,
            borderRadius: tokens.cardRadius,
            borderWidth: Math.max(2, tokens.borderWidth),
            borderStyle: visualStyle.surfaces.borderStyle,
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Image source={KATALOGO_LOGO} style={styles.brandLogo} resizeMode="cover" />
            <Text style={[styles.brandTag, { color: accent }]}>KATALOGO • {collection.name}</Text>
          </View>
          <Text
            style={[
              styles.statusTag,
              { color: palette.text, backgroundColor: palette.surface },
            ]}
          >
            {STATUS_LABELS[item.status]}
          </Text>
        </View>

        {onPressPhoto && uri ? (
          <TouchableOpacity
            testID="detail-hero-photo-btn"
            activeOpacity={0.9}
            onPress={onPressPhoto}
            style={[
              styles.photoBox,
              { backgroundColor: palette.surface, aspectRatio: photoAspect },
            ]}
          >
            <Image source={{ uri }} style={styles.photo} resizeMode="contain" />
            <View style={styles.zoomBadge}>
              <Ionicons name="expand-outline" size={14} color="#F8FAFC" />
            </View>
          </TouchableOpacity>
        ) : (
          <View
            style={[
              styles.photoBox,
              { backgroundColor: palette.surface, aspectRatio: photoAspect },
            ]}
          >
            {uri ? (
              <Image source={{ uri }} style={styles.photo} resizeMode="contain" />
            ) : (
              <Ionicons name={template.icon as any} size={52} color={accent} />
            )}
          </View>
        )}

        <Text
          style={[
            styles.title,
            { color: palette.text, fontFamily: visualStyle.fonts.display },
          ]}
        >
          {item.displayTitle}
        </Text>

        <View style={styles.metaGrid}>
          {template.fields.slice(0, 6).map((field) => {
            const val = item.customFields[field.key];
            if (val === undefined || val === null || val === '') return null;
            return (
              <View
                key={field.key}
                style={[
                  styles.metaPill,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metaLabel, { color: palette.muted }]}>{field.label}: </Text>
                <Text style={[styles.metaValue, { color: palette.text }]}>
                  {Array.isArray(val) ? val.join(', ') : String(val)}
                  {field.unit ? ` ${field.unit}` : ''}
                </Text>
              </View>
            );
          })}
          {!hidePrivateFields && typeof item.acquisition?.precoPago === 'number' ? (
            <View
              style={[
                styles.metaPill,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.metaLabel, { color: palette.muted }]}>Valor pago: </Text>
              <Text style={[styles.metaValue, { color: palette.text }]}>
                R$ {item.acquisition.precoPago.toFixed(2).replace('.', ',')}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  }
);

CollectorShareCard.displayName = 'CollectorShareCard';

const styles = StyleSheet.create({
  card: {
    borderWidth: 2,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  brandLogo: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  brandTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  statusTag: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  photoBox: {
    width: '100%',
    aspectRatio: 3 / 4,
    maxHeight: 380,
    padding: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  zoomBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaPill: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  metaValue: {
    fontSize: 11,
    fontWeight: '700',
  },
});
