import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Platform,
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
import { AtmosphericBackground } from '../../components/AtmosphericBackground';
import { CatalogItemCard, STATUS_LABELS } from '../../components/CatalogItemCard';
import { HorizontalScrollView } from '../../components/HorizontalScrollView';
import { ThemeAppearanceModal } from '../../components/ThemeAppearanceModal';
import { useApp } from '../../context/AppContext';
import { getVisualSurfaceStyle, useTheme } from '../../theme';
import { CatalogItem, FacetOptionCount, ItemStatus } from '../../types/collection';
import { showAppAlert } from '../../utils/alert';
import {
  buildShareableItemListText,
  shareFormattedTextList,
} from '../../utils/listShareExport';
import { stripAccentsAndNormalize } from '../../utils/normalization';

const KATALOGO_LOGO = require('../../../assets/favicon.png');

type ShelfSortOrder = 'recent' | 'alpha_asc' | 'brand' | 'volume_desc' | 'rating_desc';

const SORT_OPTIONS: Array<{ id: ShelfSortOrder; label: string }> = [
  { id: 'recent', label: 'Mais recentes' },
  { id: 'alpha_asc', label: 'A–Z' },
  { id: 'brand', label: 'Marca' },
  { id: 'volume_desc', label: 'Volume' },
  { id: 'rating_desc', label: 'Melhor Nota' },
];

export default function ShelfScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompactHeader = width < 480;
  const { colors, tokens, isDark, visualStyle, toggleThemeMode } = useTheme();
  const surfaceBoxStyle = getVisualSurfaceStyle(visualStyle, colors, isDark, 'box');
  const chipShapeStyle = {
    borderRadius: visualStyle.radii.chip,
    borderStyle: visualStyle.surfaces.borderStyle,
  };
  const [appearanceModalVisible, setAppearanceModalVisible] = useState(false);
  const {
    collections,
    activeCollection,
    activeTemplate,
    activeItems,
    setActiveCollection,
    pendingShelfFilter,
    clearPendingShelfFilter,
    bulkUpdateItemsStatus,
    bulkMoveItemsToCollection,
    bulkDeleteItems,
    seedDemoBeverageCans,
    openQuickSearch,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ItemStatus | 'all'>('all');
  const [selectedFacets, setSelectedFacets] = useState<Record<string, string | undefined>>({});
  const [sortOrder, setSortOrder] = useState<ShelfSortOrder>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [onlyMissingPhoto, setOnlyMissingPhoto] = useState(false);
  const [onlyMissingBarcode, setOnlyMissingBarcode] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [movePickerOpen, setMovePickerOpen] = useState(false);

  useEffect(() => {
    if (!pendingShelfFilter) return;
    setSearchQuery('');
    setStatusFilter('all');
    setOnlyMissingPhoto(false);
    setOnlyMissingBarcode(false);
    setSelectedFacets({ [pendingShelfFilter.facetKey]: pendingShelfFilter.value });
    clearPendingShelfFilter();
  }, [pendingShelfFilter, clearPendingShelfFilter]);

  const columns = width >= 1024 ? 4 : width >= 680 ? 3 : 2;
  const effectiveColumns = viewMode === 'list' ? 1 : columns;
  const gapPx = 10;
  const cardWidthPercent =
    columns === 4 ? '24.1%' : columns === 3 ? '32.2%' : '48.6%';

  const queryResult = useMemo(() => {
    const normQuery = stripAccentsAndNormalize(searchQuery);
    const words = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];

    const baseMatched = activeItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (onlyMissingPhoto && item.media && item.media.length > 0) return false;
      if (onlyMissingBarcode && item.codigoBarras && item.codigoBarras.trim()) return false;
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

    const sortedItems = [...pool].sort((a: CatalogItem, b: CatalogItem) => {
      if (sortOrder === 'alpha_asc') {
        return a.displayTitle.localeCompare(b.displayTitle, 'pt-BR');
      }
      if (sortOrder === 'brand') {
        const ba = String(a.customFields.marca || '');
        const bb = String(b.customFields.marca || '');
        return ba.localeCompare(bb, 'pt-BR') || a.displayTitle.localeCompare(b.displayTitle, 'pt-BR');
      }
      if (sortOrder === 'volume_desc') {
        const va = Number(a.customFields.volumeMl) || 0;
        const vb = Number(b.customFields.volumeMl) || 0;
        return vb - va || a.displayTitle.localeCompare(b.displayTitle, 'pt-BR');
      }
      if (sortOrder === 'rating_desc') {
        const ra = typeof a.acquisition?.notaPessoal === 'number' ? a.acquisition.notaPessoal : -1;
        const rb = typeof b.acquisition?.notaPessoal === 'number' ? b.acquisition.notaPessoal : -1;
        return rb - ra || a.displayTitle.localeCompare(b.displayTitle, 'pt-BR');
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return { items: sortedItems, facetOptions };
  }, [
    activeItems,
    activeTemplate.quickFacetKeys,
    searchQuery,
    statusFilter,
    onlyMissingPhoto,
    onlyMissingBarcode,
    selectedFacets,
    sortOrder,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    onlyMissingPhoto ||
    onlyMissingBarcode ||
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
    setOnlyMissingPhoto(false);
    setOnlyMissingBarcode(false);
    setSelectedFacets({});
  };

  const toggleSelectItem = (itemId: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedItemIds([]);
    setMovePickerOpen(false);
  };

  const handleBulkStatus = async (status: ItemStatus) => {
    if (selectedItemIds.length === 0) return;
    const count = await bulkUpdateItemsStatus(selectedItemIds, status);
    exitSelectionMode();
    showAppAlert('Status atualizado', `${count} item(ns) movido(s) para "${STATUS_LABELS[status]}".`);
  };

  const handleBulkMove = async (targetColId: string, targetName: string) => {
    if (selectedItemIds.length === 0) return;
    const count = await bulkMoveItemsToCollection(selectedItemIds, targetColId);
    exitSelectionMode();
    showAppAlert('Itens movidos', `${count} item(ns) transferido(s) para "${targetName}".`);
  };

  const handleBulkDelete = () => {
    if (selectedItemIds.length === 0) return;
    const count = selectedItemIds.length;
    showAppAlert(
      'Excluir selecionados?',
      `Deseja remover ${count} item(ns) selecionado(s) da coleção?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            await bulkDeleteItems(selectedItemIds);
            exitSelectionMode();
          },
        },
      ]
    );
  };

  const handleShareList = async () => {
    const text = buildShareableItemListText({
      collectionName: activeCollection.name,
      items: queryResult.items,
      template: activeTemplate,
      filterStatus: statusFilter,
    });
    const res = await shareFormattedTextList(activeCollection.name, text);
    if (!res.ok || Platform.OS === 'web') {
      showAppAlert(res.ok ? 'Lista pronta!' : 'Atenção', res.message);
    }
  };

  const headerElement = (
    <View style={styles.innerHeader}>
      {/* Header com troca rápida de coleção e tema Mercado/Vitrine */}
      <View style={[styles.headerRow, isCompactHeader && styles.headerRowCompact]}>
        <View style={[styles.brandHeaderLeft, isCompactHeader && styles.brandHeaderLeftCompact]}>
          <Image
            testID="katalogo-brand-logo"
            source={KATALOGO_LOGO}
            style={[
              styles.brandLogo,
              {
                borderColor: colors.border,
                borderRadius: Math.max(2, Math.min(visualStyle.radii.button, 12)),
              },
            ]}
            resizeMode="cover"
          />
          <View style={styles.titleBlock}>
            <Text
              style={[
                styles.eyebrow,
                { color: colors.primary, fontFamily: visualStyle.fonts.mono },
              ]}
              numberOfLines={1}
            >
              KATALOGO • {activeTemplate.shortLabel.toUpperCase()}
            </Text>
            <Text
              style={[
                styles.title,
                { color: colors.text, fontFamily: visualStyle.fonts.display },
              ]}
              numberOfLines={1}
            >
              {activeCollection.name}
            </Text>
          </View>
        </View>

        <View style={[styles.headerActions, isCompactHeader && styles.headerActionsCompact]}>
          <View style={styles.headerIconGroup}>
          <TouchableOpacity
            testID="global-quick-search-btn"
            onPress={openQuickSearch}
            accessibilityLabel="Busca global (Ctrl+K)"
            style={[
              styles.iconBtn,
              {
                backgroundColor: visualStyle.surfaces.cardBg,
                borderColor: colors.border,
                borderRadius: visualStyle.radii.button,
                borderStyle: visualStyle.surfaces.borderStyle,
              },
            ]}
          >
            <Ionicons name="search-outline" size={17} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            testID="open-appearance-modal-btn"
            onPress={() => setAppearanceModalVisible(true)}
            accessibilityLabel="Estilos gráficos e temas"
            style={[
              styles.iconBtn,
              {
                backgroundColor: visualStyle.surfaces.cardBg,
                borderColor: colors.border,
                borderRadius: visualStyle.radii.button,
                borderStyle: visualStyle.surfaces.borderStyle,
              },
            ]}
          >
            <Ionicons name="color-palette-outline" size={17} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            testID="theme-toggle-btn"
            onPress={toggleThemeMode}
            accessibilityLabel="Alternar modo claro e escuro"
            style={[
              styles.iconBtn,
              {
                backgroundColor: visualStyle.surfaces.cardBg,
                borderColor: colors.border,
                borderRadius: visualStyle.radii.button,
                borderStyle: visualStyle.surfaces.borderStyle,
              },
            ]}
          >
            <Ionicons
              name={isDark ? 'sunny-outline' : 'moon-outline'}
              size={17}
              color={colors.text}
            />
          </TouchableOpacity>
          </View>
          <TouchableOpacity
            testID="quick-add-btn"
            onPress={() => router.push('/(tabs)/check-add')}
            style={[
              styles.primaryPillBtn,
              {
                backgroundColor: colors.primary,
                borderRadius: visualStyle.radii.button,
              },
            ]}
          >
            <Ionicons name="add" size={17} color={visualStyle.surfaces.onPrimary} />
            <Text style={[styles.primaryPillText, { color: visualStyle.surfaces.onPrimary }]}>
              Catalogar
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Seletor rápido de coleção quando houver múltiplas */}
      {collections.length > 1 ? (
        <HorizontalScrollView
          keyboardShouldPersistTaps="handled"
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
                  chipShapeStyle,
                  {
                    backgroundColor: active ? colors.primarySoft : visualStyle.surfaces.cardBg,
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
        </HorizontalScrollView>
      ) : null}

      {/* Barra de Busca Instantânea 100% Offline */}
      <View
        style={[
          styles.searchBar,
          {
            backgroundColor: visualStyle.surfaces.cardBg,
            borderColor: colors.border,
            borderRadius: tokens.inputRadius,
            borderWidth: tokens.borderWidth,
            borderStyle: visualStyle.surfaces.borderStyle,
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
      <HorizontalScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.facetRow}
      >
        <TouchableOpacity
          onPress={() => setStatusFilter('all')}
          style={[
            styles.chip,
            chipShapeStyle,
            {
              backgroundColor: statusFilter === 'all' ? colors.primarySoft : visualStyle.surfaces.cardBg,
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
                chipShapeStyle,
                {
                  backgroundColor: active ? colors.primarySoft : visualStyle.surfaces.cardBg,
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

        <TouchableOpacity
          testID="shelf-filter-no_photo"
          onPress={() => setOnlyMissingPhoto((prev) => !prev)}
          style={[
            styles.chip,
            chipShapeStyle,
            {
              backgroundColor: onlyMissingPhoto ? colors.warningSoft : visualStyle.surfaces.cardBg,
              borderColor: onlyMissingPhoto ? colors.warning : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.chipText,
              { color: onlyMissingPhoto ? colors.warning : colors.textSecondary },
            ]}
          >
            Sem foto
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="shelf-filter-no_barcode"
          onPress={() => setOnlyMissingBarcode((prev) => !prev)}
          style={[
            styles.chip,
            chipShapeStyle,
            {
              backgroundColor: onlyMissingBarcode ? colors.warningSoft : visualStyle.surfaces.cardBg,
              borderColor: onlyMissingBarcode ? colors.warning : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.chipText,
              { color: onlyMissingBarcode ? colors.warning : colors.textSecondary },
            ]}
          >
            Sem código
          </Text>
        </TouchableOpacity>
      </HorizontalScrollView>

      {/* Ordenação Rápida Offline */}
      {activeItems.length > 1 ? (
        <View style={styles.facetGroup}>
          <Text style={[styles.facetTitle, { color: colors.textMuted }]}>Ordenar por</Text>
          <HorizontalScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.facetRow}
          >
            {SORT_OPTIONS.map((opt) => {
              const active = sortOrder === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  testID={`shelf-sort-${opt.id}`}
                  onPress={() => setSortOrder(opt.id)}
                  style={[
                    styles.chip,
                    chipShapeStyle,
                    {
                      backgroundColor: active ? colors.primarySoft : visualStyle.surfaces.cardBg,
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
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </HorizontalScrollView>
        </View>
      ) : null}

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
            <HorizontalScrollView
              keyboardShouldPersistTaps="handled"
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
                      chipShapeStyle,
                      {
                        backgroundColor: active ? colors.primarySoft : visualStyle.surfaces.cardBg,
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
            </HorizontalScrollView>
          </View>
        );
      })}

      {/* Contagem e Ferramentas da Vitrine */}
      <View style={styles.toolbarRow}>
        <Text style={[styles.resultMeta, { color: colors.textMuted }]}>
          Exibindo {queryResult.items.length} de {activeItems.length} itens offline
        </Text>

        <View style={styles.toolbarActions}>
          <TouchableOpacity
            testID="shelf-view-mode-btn"
            onPress={() => setViewMode((prev) => (prev === 'grid' ? 'list' : 'grid'))}
            style={[
              styles.miniToolBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons
              name={viewMode === 'grid' ? 'list-outline' : 'grid-outline'}
              size={15}
              color={colors.text}
            />
            <Text style={[styles.miniToolText, { color: colors.text }]}>
              {viewMode === 'grid' ? 'Lista' : 'Grade'}
            </Text>
          </TouchableOpacity>

          {activeItems.length > 0 ? (
            <>
              <TouchableOpacity
                testID="shelf-selection-toggle-btn"
                onPress={() => {
                  if (selectionMode) exitSelectionMode();
                  else setSelectionMode(true);
                }}
                style={[
                  styles.miniToolBtn,
                  {
                    backgroundColor: selectionMode ? colors.primarySoft : colors.surface,
                    borderColor: selectionMode ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="checkbox-outline"
                  size={15}
                  color={selectionMode ? colors.primary : colors.text}
                />
                <Text
                  style={[
                    styles.miniToolText,
                    { color: selectionMode ? colors.primary : colors.text },
                  ]}
                >
                  {selectionMode ? 'Sair' : 'Selecionar'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="shelf-share-list-btn"
                onPress={handleShareList}
                style={[
                  styles.miniToolBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="share-social-outline" size={15} color={colors.primary} />
                <Text style={[styles.miniToolText, { color: colors.primary }]}>Compartilhar</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </View>
      </View>

      {selectionMode ? (
        <View
          testID="shelf-bulk-bar"
          style={[
            styles.bulkBar,
            surfaceBoxStyle,
            { borderColor: colors.primary },
          ]}
        >
          <Text style={[styles.bulkTitle, { color: colors.text }]}>
            {selectedItemIds.length} selecionado(s)
          </Text>
          <View style={styles.bulkActionsWrap}>
            <TouchableOpacity
              testID="shelf-bulk-select-all"
              onPress={() => setSelectedItemIds(queryResult.items.map((i) => i.id))}
              style={[
                styles.miniToolBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.miniToolText, { color: colors.text }]}>Todos</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="shelf-bulk-in_collection"
              onPress={() => handleBulkStatus('in_collection')}
              style={[
                styles.miniToolBtn,
                { backgroundColor: colors.successSoft, borderColor: colors.success },
              ]}
            >
              <Text style={[styles.miniToolText, { color: colors.success }]}>Coleção</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="shelf-bulk-wishlist"
              onPress={() => handleBulkStatus('wishlist')}
              style={[
                styles.miniToolBtn,
                { backgroundColor: colors.warningSoft, borderColor: colors.warning },
              ]}
            >
              <Text style={[styles.miniToolText, { color: colors.warning }]}>Wishlist</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="shelf-bulk-duplicate_trade"
              onPress={() => handleBulkStatus('duplicate_trade')}
              style={[
                styles.miniToolBtn,
                { backgroundColor: colors.infoSoft, borderColor: colors.info },
              ]}
            >
              <Text style={[styles.miniToolText, { color: colors.info }]}>Repetida</Text>
            </TouchableOpacity>
            {collections.length > 1 ? (
              <TouchableOpacity
                testID="shelf-bulk-move-toggle"
                onPress={() => setMovePickerOpen((prev) => !prev)}
                style={[
                  styles.miniToolBtn,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                ]}
              >
                <Text style={[styles.miniToolText, { color: colors.primary }]}>Mover</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              testID="shelf-bulk-delete"
              onPress={handleBulkDelete}
              style={[
                styles.miniToolBtn,
                { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
              ]}
            >
              <Text style={[styles.miniToolText, { color: colors.danger }]}>Excluir</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="shelf-bulk-cancel"
              onPress={exitSelectionMode}
              style={[
                styles.miniToolBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.miniToolText, { color: colors.textMuted }]}>Cancelar</Text>
            </TouchableOpacity>
          </View>

          {movePickerOpen && collections.length > 1 ? (
            <View style={styles.bulkActionsWrap}>
              {collections
                .filter((c) => c.id !== activeCollection.id)
                .map((col) => (
                  <TouchableOpacity
                    key={col.id}
                    onPress={() => handleBulkMove(col.id, col.name)}
                    style={[
                      styles.chip,
                      { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: colors.primary }]}>
                      → {col.name}
                    </Text>
                  </TouchableOpacity>
                ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const emptyElement = (
    <View style={styles.emptyOuter}>
      <View
        style={[
          styles.emptyBox,
          surfaceBoxStyle,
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
    </View>
  );

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <AtmosphericBackground />
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={styles.safeTransparent}
      >
        <FlatList
        key={`shelf-${viewMode}-${effectiveColumns}`}
        data={queryResult.items}
        keyExtractor={(item) => item.id}
        numColumns={effectiveColumns}
        ListHeaderComponent={headerElement}
        ListEmptyComponent={emptyElement}
        columnWrapperStyle={
          effectiveColumns > 1 ? [styles.gridRow, { gap: gapPx }] : undefined
        }
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={({ item }) => (
          <View
            style={
              viewMode === 'list'
                ? styles.listRowWrap
                : [styles.gridItem, { width: cardWidthPercent as any }]
            }
          >
            <CatalogItemCard
              testID={`shelf-card-${item.id}`}
              item={item}
              template={activeTemplate}
              layout={viewMode}
              selectionMode={selectionMode}
              selected={selectedItemIds.includes(item.id)}
              onLongPress={() => {
                if (!selectionMode) {
                  setSelectionMode(true);
                  setSelectedItemIds([item.id]);
                } else {
                  toggleSelectItem(item.id);
                }
              }}
              onPress={() => {
                if (selectionMode) {
                  toggleSelectItem(item.id);
                } else {
                  router.push({ pathname: '/item/[id]', params: { id: item.id } });
                }
              }}
            />
          </View>
        )}
        />
      </SafeAreaView>
      <ThemeAppearanceModal
        visible={appearanceModalVisible}
        onClose={() => setAppearanceModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  safeTransparent: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  innerHeader: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    gap: 12,
    marginBottom: 12,
  },
  emptyOuter: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
  },
  gridRow: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    marginBottom: 10,
  },
  gridItem: {
    minWidth: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerRowCompact: {
    flexWrap: 'wrap',
    gap: 8,
  },
  brandHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandHeaderLeftCompact: {
    flex: 0,
    width: '100%',
    minWidth: '100%',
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
    gap: 6,
  },
  headerActionsCompact: {
    width: '100%',
    justifyContent: 'space-between',
  },
  headerIconGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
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
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  toolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  miniToolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  miniToolText: {
    fontSize: 11,
    fontWeight: '800',
  },
  bulkBar: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  bulkTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  bulkActionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  listRowWrap: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    marginBottom: 8,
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
