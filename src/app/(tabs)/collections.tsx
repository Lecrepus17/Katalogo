import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../context/AppContext';
import {
  createCustomTemplateFromFields,
  NATIVE_COLLECTION_PRESETS,
} from '../../data/presets/collectionPresets';
import { useTheme } from '../../theme';
import { CollectionPresetId, TemplateFieldDefinition } from '../../types/collection';
import { showAppAlert } from '../../utils/alert';

export default function CollectionsAndStatsScreen() {
  const { colors } = useTheme();
  const {
    collections,
    activeCollection,
    activeTemplate,
    activeStats,
    setActiveCollection,
    createCollection,
  } = useApp();

  const [newName, setNewName] = useState('');
  const [selectedPresetId, setSelectedPresetId] =
    useState<CollectionPresetId>('preset_beverage_cans');
  const [extraFieldLabel, setExtraFieldLabel] = useState('');

  const handleCreateCollection = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      showAppAlert('Nome obrigatório', 'Informe um nome para a nova coleção.');
      return;
    }

    let customTpl = undefined;
    if (selectedPresetId === 'preset_custom_free' && extraFieldLabel.trim()) {
      const extraField: TemplateFieldDefinition = {
        key: extraFieldLabel
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_'),
        label: extraFieldLabel.trim(),
        type: 'text',
        isFacet: true,
      };
      customTpl = createCustomTemplateFromFields({
        id: `tpl_custom_${Date.now()}`,
        name: trimmed,
        basePresetId: 'preset_custom_free',
        extraFields: [extraField],
      });
    }

    await createCollection({
      name: trimmed,
      templateId: customTpl ? customTpl.id : selectedPresetId,
      customTemplate: customTpl,
    });
    setNewName('');
    setExtraFieldLabel('');
    showAppAlert('Coleção criada!', `"${trimmed}" já está ativa na sua Prateleira.`);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.innerContainer}>
          <Text style={[styles.pageTitle, { color: colors.text }]}>
            Estatísticas & Multi-Coleção
          </Text>

          {/* Dashboard da Prateleira Ativa */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Painel: {activeCollection.name}
            </Text>
            <View style={styles.kpiGrid}>
              {[
                { label: 'Total', value: activeStats.totalItems, color: colors.text },
                {
                  label: 'Na Coleção',
                  value: activeStats.inCollectionCount,
                  color: colors.success,
                },
                { label: 'Wishlist', value: activeStats.wishlistCount, color: colors.warning },
                {
                  label: 'Repetidas',
                  value: activeStats.duplicateTradeCount,
                  color: colors.info,
                },
              ].map((kpi) => (
                <View
                  key={kpi.label}
                  style={[
                    styles.kpiCard,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.kpiValue, { color: kpi.color }]}>{kpi.value}</Text>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>{kpi.label}</Text>
                </View>
              ))}
            </View>

            {activeStats.totalEstimatedSpent > 0 || activeStats.averageRating !== null ? (
              <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                Investimento registrado: R$ {activeStats.totalEstimatedSpent.toFixed(2)}
                {activeStats.averageRating !== null
                  ? ` • Nota média: ★ ${activeStats.averageRating}/5`
                  : ''}
              </Text>
            ) : null}

            {activeStats.topBrands.length > 0 ? (
              <View style={styles.rankSection}>
                <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                  Top Marcas ({activeTemplate.shortLabel})
                </Text>
                <View style={styles.chipsWrap}>
                  {activeStats.topBrands.map((b) => (
                    <View
                      key={b.label}
                      style={[
                        styles.statChip,
                        { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                      ]}
                    >
                      <Text style={[styles.statChipText, { color: colors.primary }]}>
                        {b.label}: {b.count}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {activeStats.byVolume.length > 0 ? (
              <View style={styles.rankSection}>
                <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                  Distribuição por Volume
                </Text>
                <View style={styles.chipsWrap}>
                  {activeStats.byVolume.map((v) => (
                    <View
                      key={v.label}
                      style={[
                        styles.statChip,
                        { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.statChipText, { color: colors.text }]}>
                        {v.label}: {v.count}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          {/* Lista de Coleções Existentes */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>Minhas Coleções</Text>
            {collections.map((col) => {
              const active = col.id === activeCollection.id;
              return (
                <TouchableOpacity
                  key={col.id}
                  onPress={() => setActiveCollection(col.id)}
                  style={[
                    styles.collectionRow,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={(col.icon || 'folder-outline') as any}
                    size={22}
                    color={active ? colors.primary : colors.textSecondary}
                  />
                  <View style={styles.collectionInfo}>
                    <Text style={[styles.collectionName, { color: colors.text }]}>
                      {col.name}
                    </Text>
                    <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                      Template: {col.templateId}
                    </Text>
                  </View>
                  {active ? (
                    <Text style={[styles.activeTag, { color: colors.primary }]}>Ativa</Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Criar Nova Coleção a partir dos 5 Presets Nativos */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Nova Coleção (Templates Dinâmicos)
            </Text>
            <TextInput
              testID="new-collection-name-input"
              value={newName}
              onChangeText={setNewName}
              placeholder="Nome da coleção (ex: Hot Wheels JDM, Moedas Olímpicas)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
              Escolha um Preset Nativo:
            </Text>
            <View style={styles.presetsGrid}>
              {NATIVE_COLLECTION_PRESETS.map((preset) => {
                const selected = selectedPresetId === preset.presetId;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    testID={`preset-card-${preset.presetId}`}
                    onPress={() => setSelectedPresetId(preset.presetId)}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: selected ? colors.primarySoft : colors.surfaceElevated,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={preset.icon as any}
                      size={20}
                      color={selected ? colors.primary : colors.textSecondary}
                    />
                    <Text style={[styles.presetTitle, { color: colors.text }]}>
                      {preset.name}
                    </Text>
                    <Text style={[styles.presetDesc, { color: colors.textMuted }]} numberOfLines={2}>
                      {preset.description}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {selectedPresetId === 'preset_custom_free' ? (
              <TextInput
                value={extraFieldLabel}
                onChangeText={setExtraFieldLabel}
                placeholder="Campo extra opcional para filtro (ex: Raridade, Série)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            ) : null}

            <TouchableOpacity
              testID="create-collection-btn"
              onPress={handleCreateCollection}
              style={[styles.createBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.createBtnText, { color: colors.primaryText }]}>
                Criar e Ativar Coleção
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  innerContainer: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 14 },
  pageTitle: { fontSize: 22, fontWeight: '800' },
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  boxTitle: { fontSize: 16, fontWeight: '800' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiCard: {
    flex: 1,
    minWidth: 110,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    gap: 2,
  },
  kpiValue: { fontSize: 22, fontWeight: '900' },
  kpiLabel: { fontSize: 11, fontWeight: '700' },
  metaNote: { fontSize: 12 },
  rankSection: { gap: 6 },
  rankTitle: { fontSize: 12, fontWeight: '700' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statChipText: { fontSize: 12, fontWeight: '700' },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  collectionInfo: { flex: 1, gap: 2 },
  collectionName: { fontSize: 14, fontWeight: '800' },
  activeTag: { fontSize: 12, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  presetsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetCard: {
    width: '48.5%',
    minWidth: 150,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  presetTitle: { fontSize: 13, fontWeight: '800' },
  presetDesc: { fontSize: 11, lineHeight: 15 },
  createBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  createBtnText: { fontSize: 14, fontWeight: '800' },
});
