import React, { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CatalogItemCard, STATUS_LABELS } from '../../components/CatalogItemCard';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../theme';
import { FacetOptionCount, ItemStatus } from '../../types/collection';
import { stripAccentsAndNormalize } from '../../utils/normalization';

const KATALOGO_LOGO = require('../../../assets/icon.png');

export default function ShelfScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { colors, tokens, isDark, toggleThemeMode } = useTheme();
  const {
    collections,
    activeCollection,
    activeTemplate,
    activeItems,
    setActiveCollection,
    seedDemoBeverageCans,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ItemStatus | 'all'>('all');
  const [selectedFacets, setSelectedFacets] = useState<Record<string, string | undefined>>({});

  const columns = width >= 1024 ? 4 : width >= 680 ? 3 : 2;
  const cardBasisPercent =
    columns === 4 ? '23.8%' : columns === 3 ? '31.8%' : '48.2%';

  const queryResult = useMemo(() => {
    const normQuery = stripAccentsAndNormalize(searchQuery);
    const words = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];

    const baseMatched = activeItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (words.length === 0) return true;
      const joined = item.searchTokens.join(' ');
      return words.every((w) => joined.includes(w));
    });

    const facetOptions: Record<string, FacetOptionCount[]> = {};
    let pool = baseMatched;

    for (const facetKey of activeTemplate.quickFacetKeys) {
      const map = new Map<string, { label: string; count: number }>();
      for (const item of pool) {
        const raw = item.customFields[facetKey];
        if (raw === undefined || raw === null || raw === '') continue;
        const val = Array.isArray(raw) ? raw[0] : String(raw);
        if (!val) continue;
        const normKey = stripAccentsAndNormalize(val);
        const label =
          facetKey === 'volumeMl' && !val.toLowerCase().includes('ml')
            ? `${val} mL`
            : val;
        const prev = map.get(normKey);
        map.set(normKey, { label: prev?.label || label, count: (prev?.count || 0) + 1 });
      }
      facetOptions[facetKey] = Array.from(map.entries())
        .map(([value, meta]) => ({ value, label: meta.label, count: meta.count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

      const selected = selectedFacets[facetKey];
      if (selected) {
        pool = pool.filter((item) => {
          const raw = item.customFields[facetKey];
          if (raw === undefined || raw === null) return false;
          const str = Array.isArray(raw) ? raw.join(' ') : String(raw);
          return stripAccentsAndNormalize(str) === selected;
        });
      }
    }

    return { items: pool, facetOptions };
  }, [activeItems, activeTemplate.quickFacetKeys, searchQuery, statusFilter, selectedFacets]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    Object.values(selectedFacets).some(Boolean);

  const toggleFacet = (key: string, value: string) => {
    setSelectedFacets((prev) => ({
      ...prev,
      [key]: prev[key] === value ? undefined : value,
    }));
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSelectedFacets({});
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.innerContainer}>
          {/* Header com troca rápida de coleção e tema Mercado/Vitrine */}
          <View style={styles.headerRow}>
            <View style={styles.brandHeaderLeft}>
              <Image
                testID="katalogo-brand-logo"
                source={KATALOGO_LOGO}
                style={[styles.brandLogo, { borderColor: colors.border }]}
                resizeMode="cover"
              />
              <View style={styles.titleBlock}>
                <Text style={[styles.eyebrow, { color: colors.primary }]}>
                  KATALOGO • {activeTemplate.shortLabel.toUpperCase()}
                </Text>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                  {activeCollection.name}
                </Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                testID="theme-toggle-btn"
                onPress={toggleThemeMode}
                style={[
                  styles.iconBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons
                  name={isDark ? 'sunny-outline' : 'moon-outline'}
                  size={18}
                  color={colors.text}
                />
              </TouchableOpacity>
              <TouchableOpacity
                testID="quick-add-btn"
                onPress={() => router.push('/(tabs)/check-add')}
                style={[styles.primaryPillBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="add" size={18} color={colors.primaryText} />
                <Text style={[styles.primaryPillText, { color: colors.primaryText }]}>
                  Catalogar
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Seletor rápido de coleção quando houver múltiplas */}
          {collections.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.collectionsStrip}
            >
              {collections.map((col) => {
                const active = col.id === activeCollection.id;
                return (
                  <TouchableOpacity
                    key={col.id}
                    onPress={() => {
                      clearAllFilters();
                      setActiveCollection(col.id);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.primary : colors.textSecondary },
                      ]}
                    >
                      {col.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Barra de Busca Instantânea 100% Offline */}
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: tokens.inputRadius,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.textMuted} />
            <TextInput
              testID="shelf-search-input"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar marca, sabor, volume, código..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
            {hasActiveFilters ? (
              <TouchableOpacity onPress={clearAllFilters}>
                <Text style={[styles.clearText, { color: colors.primary }]}>Limpar</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Chips de Status */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.facetRow}
          >
            <TouchableOpacity
              onPress={() => setStatusFilter('all')}
              style={[
                styles.chip,
                {
                  backgroundColor: statusFilter === 'all' ? colors.primarySoft : colors.surface,
                  borderColor: statusFilter === 'all' ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: statusFilter === 'all' ? colors.primary : colors.textSecondary },
                ]}
              >
                Todos ({activeItems.length})
              </Text>
            </TouchableOpacity>

            {(['in_collection', 'wishlist', 'duplicate_trade'] as ItemStatus[]).map((st) => {
              const active = statusFilter === st;
              return (
                <TouchableOpacity
                  key={st}
                  onPress={() => setStatusFilter(active ? 'all' : st)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {STATUS_LABELS[st]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Chips Facetados Dinâmicos (Marca -> Sabor -> Volume) */}
          {activeTemplate.quickFacetKeys.map((facetKey) => {
            const options = queryResult.facetOptions[facetKey] || [];
            if (options.length === 0) return null;
            const fieldDef = activeTemplate.fields.find((f) => f.key === facetKey);
            return (
              <View key={facetKey} style={styles.facetGroup}>
                <Text style={[styles.facetTitle, { color: colors.textMuted }]}>
                  {fieldDef?.label || facetKey}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.facetRow}
                >
                  {options.map((opt) => {
                    const active = selectedFacets[facetKey] === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        onPress={() => toggleFacet(facetKey, opt.value)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primarySoft : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? colors.primary : colors.textSecondary },
                          ]}
                        >
                          {opt.label} ({opt.count})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            );
          })}

          {/* Contagem e Grade da Vitrine */}
          <Text style={[styles.resultMeta, { color: colors.textMuted }]}>
            Exibindo {queryResult.items.length} de {activeItems.length} itens offline
          </Text>

          {queryResult.items.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: tokens.boxRadius,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <Ionicons name={activeTemplate.icon as any} size={42} color={colors.primary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {activeItems.length === 0
                  ? 'Sua prateleira ainda está vazia'
                  : 'Nenhum item combina com os filtros'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                {activeItems.length === 0
                  ? 'Importe suas fotos em lote, tire uma foto com IA Vision ou carregue 4 latinhas de exemplo para testar o Modo Mercado.'
                  : 'Toque em Limpar para ver todos os itens da sua coleção.'}
              </Text>

              <View style={styles.emptyActions}>
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/check-add')}
                  style={[styles.primaryPillBtn, { backgroundColor: colors.primary }]}
                >
                  <Ionicons name="camera-outline" size={16} color={colors.primaryText} />
                  <Text style={[styles.primaryPillText, { color: colors.primaryText }]}>
                    Importar / Foto IA
                  </Text>
                </TouchableOpacity>

                {activeItems.length === 0 &&
                activeTemplate.presetId === 'preset_beverage_cans' ? (
                  <TouchableOpacity
                    testID="seed-demo-cans-btn"
                    onPress={() => seedDemoBeverageCans()}
                    style={[
                      styles.secondaryPillBtn,
                      { borderColor: colors.border, backgroundColor: colors.surfaceElevated },
                    ]}
                  >
                    <Text style={[styles.secondaryPillText, { color: colors.text }]}>
                      Carregar Exemplos
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.grid}>
              {queryResult.items.map((item) => (
                <View key={item.id} style={{ width: cardBasisPercent as any }}>
                  <CatalogItemCard
                    testID={`shelf-card-${item.id}`}
                    item={item}
                    template={activeTemplate}
                    onPress={() =>
                      router.push({ pathname: '/item/[id]', params: { id: item.id } })
                    }
                  />
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  innerContainer: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandLogo: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  primaryPillText: {
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryPillBtn: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  secondaryPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  collectionsStrip: {
    gap: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '800',
  },
  facetGroup: {
    gap: 4,
  },
  facetTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  facetRow: {
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  resultMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 460,
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
});
