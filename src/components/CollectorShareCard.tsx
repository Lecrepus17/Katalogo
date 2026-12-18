import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CatalogItem, Collection, CollectionTemplate } from '../types/collection';
import { STATUS_LABELS } from './CatalogItemCard';

const KATALOGO_LOGO = require('../../assets/icon.png');

interface CollectorShareCardProps {
  item: CatalogItem;
  collection: Collection;
  template: CollectionTemplate;
  resolvedPhotoUri?: string;
}

/**
 * Card estilizado de alta legibilidade projetado para captura PNG via react-native-view-shot.
 */
export const CollectorShareCard = React.forwardRef<
  React.ComponentRef<typeof View>,
  CollectorShareCardProps
>(({ item, collection, template, resolvedPhotoUri }, ref) => {
    const uri = resolvedPhotoUri || item.media[0]?.uri || item.media[0]?.thumbnailUri;
    const accent = collection.accentColor || template.accentColor || '#10B981';

    return (
      <View ref={ref} collapsable={false} style={[styles.card, { borderColor: accent }]}>
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Image source={KATALOGO_LOGO} style={styles.brandLogo} resizeMode="cover" />
            <Text style={[styles.brandTag, { color: accent }]}>KATALOGO • {collection.name}</Text>
          </View>
          <Text style={styles.statusTag}>{STATUS_LABELS[item.status]}</Text>
        </View>

        <View style={styles.photoBox}>
          {uri ? (
            <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
          ) : (
            <Ionicons name={template.icon as any} size={52} color={accent} />
          )}
        </View>

        <Text style={styles.title}>{item.displayTitle}</Text>

        <View style={styles.metaGrid}>
          {template.fields.slice(0, 6).map((field) => {
            const val = item.customFields[field.key];
            if (val === undefined || val === null || val === '') return null;
            return (
              <View key={field.key} style={styles.metaPill}>
                <Text style={styles.metaLabel}>{field.label}: </Text>
                <Text style={styles.metaValue}>
                  {Array.isArray(val) ? val.join(', ') : String(val)}
                  {field.unit ? ` ${field.unit}` : ''}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  }
);

CollectorShareCard.displayName = 'CollectorShareCard';

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0B0F17',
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
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#1B2434',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  photoBox: {
    height: 180,
    borderRadius: 12,
    backgroundColor: '#131A26',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: '#F8FAFC',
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
    backgroundColor: '#131A26',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  metaValue: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
});
