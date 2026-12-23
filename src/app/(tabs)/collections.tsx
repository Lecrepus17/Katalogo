import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AtmosphericBackground } from '../../components/AtmosphericBackground';
import { CatalogPdfExportModal } from '../../components/CatalogPdfExportModal';
import { useApp } from '../../context/AppContext';
import {
  createCustomTemplateFromFields,
  NATIVE_COLLECTION_PRESETS,
  resolveTemplateById,
} from '../../data/presets/collectionPresets';
import { getVisualSurfaceStyle, useTheme } from '../../theme';
import {
  Collection,
  CollectionPresetId,
  ItemStatus,
  TemplateFieldDefinition,
} from '../../types/collection';
import { showAppAlert } from '../../utils/alert';
import { copyToClipboard } from '../../utils/clipboard';
import {
  decodeTemplateShareCode,
  encodeTemplateShareCode,
} from '../../utils/compactSharing';
import {
  buildShareableItemListText,
  shareFormattedTextList,
} from '../../utils/listShareExport';
import { stripAccentsAndNormalize } from '../../utils/normalization';

function parseCustomFieldsInput(rawText: string): TemplateFieldDefinition[] {
  return rawText
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((label) => ({
      key: label
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, ''),
      label,
      type: 'text' as const,
      isFacet: true,
    }))
    .filter((f) => Boolean(f.key));
}

export default function CollectionsAndStatsScreen() {
  const router = useRouter();
  const { colors, isDark, visualStyle } = useTheme();
  const surfaceBoxStyle = getVisualSurfaceStyle(visualStyle, colors, isDark, 'box');
  const {
    collections,
    customTemplates,
    allItems,
    activeItems,
    activeCollection,
    activeTemplate,
    activeStats,
    setActiveCollection,
    requestShelfFilter,
    createCollection,
    updateCollection,
    deleteCollection,
    updateCustomTemplate,
  } = useApp();

  const handleJumpToShelfFacet = (facetKey: string, rawLabel: string) => {
    const cleaned =
      facetKey === 'volumeMl' ? rawLabel.replace(/\s*mL$/i, '').trim() : rawLabel;
    requestShelfFilter(facetKey, stripAccentsAndNormalize(cleaned));
    router.push('/(tabs)');
  };

  const handleShareStatusList = async (status: ItemStatus) => {
    const text = buildShareableItemListText({
      collectionName: activeCollection.name,
      items: activeItems,
      template: activeTemplate,
      filterStatus: status,
    });
    const label = status === 'wishlist' ? 'Wishlist' : 'Repetidas para Troca';
    const res = await shareFormattedTextList(`${label} - ${activeCollection.name}`, text);
    if (!res.ok || Platform.OS === 'web') {
      showAppAlert(res.ok ? `${label} pronta!` : 'Atenção', res.message);
    }
  };

  // Criação de coleção
  const [newName, setNewName] = useState('');
  const [selectedPresetId, setSelectedPresetId] =
    useState<CollectionPresetId>('preset_beverage_cans');
  const [extraFieldLabel, setExtraFieldLabel] = useState('');

  // Edição inline de coleção & template customizado
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColName, setEditColName] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [newCustomFieldInput, setNewCustomFieldInput] = useState('');
  const [pdfModalVisible, setPdfModalVisible] = useState(false);
  const [importTplCode, setImportTplCode] = useState('');

  const handleShareTemplateCode = async () => {
    const code = encodeTemplateShareCode(activeTemplate);
    const ok = await copyToClipboard(code, `Template ${activeTemplate.name}`);
    showAppAlert(
      ok ? 'Código do Template copiado!' : 'Atenção',
      ok
        ? 'Compartilhe o código KATALOGO-TPL-v1: para que outra pessoa importe este template.'
        : 'Não foi possível copiar o código.'
    );
  };

  const handleImportTemplateCode = async () => {
    try {
      const tpl = decodeTemplateShareCode(importTplCode);
      await createCollection({
        name: tpl.name,
        description: tpl.description,
        templateId: tpl.id,
        customTemplate: tpl,
      });
      setImportTplCode('');
      showAppAlert(
        'Template importado!',
        `Nova coleção "${tpl.name}" criada com ${tpl.fields.length} campo(s).`
      );
    } catch (err) {
      showAppAlert(
        'Código inválido',
        err instanceof Error ? err.message : 'Verifique o código KATALOGO-TPL-v1: colado.'
      );
    }
  };

  const handleCreateCollection = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      showAppAlert('Nome obrigatório', 'Informe um nome para a nova coleção.');
      return;
    }

    let customTpl = undefined;
    if (selectedPresetId === 'preset_custom_free') {
      const extraFields = parseCustomFieldsInput(extraFieldLabel);
      if (extraFields.length > 0) {
        customTpl = createCustomTemplateFromFields({
          id: `tpl_custom_${Date.now()}`,
          name: trimmed,
          basePresetId: 'preset_custom_free',
          extraFields,
        });
      }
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

  const handleStartEditCollection = (col: Collection) => {
    if (editingColId === col.id) {
      setEditingColId(null);
      return;
    }
    setEditingColId(col.id);
    setEditColName(col.name);
    setEditColDesc(col.description || '');
    setNewCustomFieldInput('');
  };

  const handleSaveCollectionEdit = async (col: Collection) => {
    const trimmed = editColName.trim();
    if (!trimmed) {
      showAppAlert('Nome obrigatório', 'A coleção precisa ter um nome.');
      return;
    }
    await updateCollection({
      ...col,
      name: trimmed,
      description: editColDesc.trim() || undefined,
    });
    setEditingColId(null);
    showAppAlert('Coleção atualizada!', `"${trimmed}" foi salva.`);
  };

  const handleAddFieldToCustomTemplate = async (col: Collection) => {
    const parsed = parseCustomFieldsInput(newCustomFieldInput);
    if (parsed.length === 0) return;

    const currentTpl = resolveTemplateById(col.templateId, customTemplates);
    if (currentTpl.isNativePreset) {
      // Clona para template customizado editável para não alterar o preset nativo
      const cloned = createCustomTemplateFromFields({
        id: `tpl_custom_${Date.now()}`,
        name: col.name,
        basePresetId: currentTpl.presetId,
        extraFields: parsed,
      });
      await updateCustomTemplate(cloned);
      await updateCollection({ ...col, templateId: cloned.id });
    } else {
      const existingKeys = new Set(currentTpl.fields.map((f) => f.key));
      const newOnes = parsed.filter((f) => !existingKeys.has(f.key));
      if (newOnes.length === 0) {
        showAppAlert('Campo já existe', 'Esse campo já faz parte deste template.');
        return;
      }
      const nextFields = [...currentTpl.fields, ...newOnes];
      const nextFacets = Array.from(
        new Set([...currentTpl.quickFacetKeys, ...newOnes.map((f) => f.key)])
      ).slice(0, 5);
      await updateCustomTemplate({
        ...currentTpl,
        fields: nextFields,
        quickFacetKeys: nextFacets,
      });
    }
    setNewCustomFieldInput('');
  };

  const handleRemoveFieldFromCustomTemplate = async (
    col: Collection,
    fieldKey: string
  ) => {
    const currentTpl = resolveTemplateById(col.templateId, customTemplates);
    if (currentTpl.isNativePreset) return;
    if (currentTpl.fields.length <= 1) {
      showAppAlert('Atenção', 'O template precisa manter ao menos 1 campo.');
      return;
    }
    await updateCustomTemplate({
      ...currentTpl,
      fields: currentTpl.fields.filter((f) => f.key !== fieldKey),
      quickFacetKeys: currentTpl.quickFacetKeys.filter((k) => k !== fieldKey),
    });
  };

  const handleDeleteCollection = (col: Collection) => {
    const count = allItems.filter((i) => i.collectionId === col.id).length;
    const isLast = collections.length <= 1;
    const detailMsg = isLast
      ? `Deseja excluir "${col.name}" (${count} item(ns))? Como é sua única coleção, uma nova prateleira vazia será criada automaticamente.`
      : `Deseja excluir "${col.name}" e seus ${count} item(ns)? Todos os itens desta coleção também serão removidos.`;

    showAppAlert('Excluir coleção?', detailMsg, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          if (editingColId === col.id) setEditingColId(null);
          await deleteCollection(col.id);
        },
      },
    ]);
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <AtmosphericBackground />
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={styles.safeTransparent}
      >
        <KeyboardAvoidingView
          style={styles.safe}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
          <View style={styles.innerContainer}>
            <Text
              style={[
                styles.pageTitle,
                { color: colors.text, fontFamily: visualStyle.fonts.display },
              ]}
            >
              Estatísticas & Multi-Coleção
            </Text>

          {/* Dashboard da Prateleira Ativa */}
          <View
            style={[
              styles.box,
              surfaceBoxStyle,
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

            <View style={styles.rowActionsWrap}>
              <TouchableOpacity
                testID="collections-share-wishlist-btn"
                onPress={() => handleShareStatusList('wishlist')}
                style={[
                  styles.smallBtn,
                  { backgroundColor: colors.warningSoft, borderColor: colors.warning },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.warning }]}>
                  Compartilhar Wishlist ({activeStats.wishlistCount})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="collections-share-trades-btn"
                onPress={() => handleShareStatusList('duplicate_trade')}
                style={[
                  styles.smallBtn,
                  { backgroundColor: colors.infoSoft, borderColor: colors.info },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.info }]}>
                  Compartilhar Repetidas ({activeStats.duplicateTradeCount})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="collections-export-pdf-btn"
                onPress={() => setPdfModalVisible(true)}
                style={[
                  styles.smallBtn,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.primary }]}>
                  Catálogo PDF
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="collections-share-template-code-btn"
                onPress={handleShareTemplateCode}
                style={[
                  styles.smallBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.text }]}>
                  Copiar Template
                </Text>
              </TouchableOpacity>
            </View>

            {activeStats.topBrands.length > 0 ? (
              <View style={styles.rankSection}>
                <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                  Top Marcas ({activeTemplate.shortLabel}) — toque para filtrar na Prateleira
                </Text>
                <View style={styles.barsList}>
                  {activeStats.topBrands.map((b) => {
                    const max = activeStats.topBrands[0]?.count || 1;
                    const pct = Math.max(8, Math.round((b.count / max) * 100));
                    return (
                      <TouchableOpacity
                        key={b.label}
                        testID={`stat-brand-bar-${stripAccentsAndNormalize(b.label)}`}
                        onPress={() => handleJumpToShelfFacet('marca', b.label)}
                        style={styles.barItem}
                      >
                        <View style={styles.barLabelRow}>
                          <Text style={[styles.barLabel, { color: colors.text }]} numberOfLines={1}>
                            {b.label}
                          </Text>
                          <Text style={[styles.barCount, { color: colors.primary }]}>
                            {b.count}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.barTrack,
                            { backgroundColor: colors.surfaceElevated },
                          ]}
                        >
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${pct}%` as any,
                                backgroundColor: colors.primary,
                              },
                            ]}
                          />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {activeStats.byVolume.length > 0 ? (
              <View style={styles.rankSection}>
                <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                  Distribuição por Volume — toque para filtrar na Prateleira
                </Text>
                <View style={styles.barsList}>
                  {activeStats.byVolume.map((v) => {
                    const max = Math.max(...activeStats.byVolume.map((x) => x.count), 1);
                    const pct = Math.max(8, Math.round((v.count / max) * 100));
                    return (
                      <TouchableOpacity
                        key={v.label}
                        testID={`stat-volume-bar-${stripAccentsAndNormalize(v.label)}`}
                        onPress={() => handleJumpToShelfFacet('volumeMl', v.label)}
                        style={styles.barItem}
                      >
                        <View style={styles.barLabelRow}>
                          <Text style={[styles.barLabel, { color: colors.text }]} numberOfLines={1}>
                            {v.label}
                          </Text>
                          <Text style={[styles.barCount, { color: colors.accent }]}>
                            {v.count}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.barTrack,
                            { backgroundColor: colors.surfaceElevated },
                          ]}
                        >
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${pct}%` as any,
                                backgroundColor: colors.accent,
                              },
                            ]}
                          />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>

          {/* Lista de Coleções Existentes com Edição & Exclusão */}
          <View
            style={[
              styles.box,
              surfaceBoxStyle,
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>Minhas Coleções</Text>
            {collections.map((col) => {
              const active = col.id === activeCollection.id;
              const isEditing = editingColId === col.id;
              const colItemCount = allItems.filter((i) => i.collectionId === col.id).length;
              const colTemplate = resolveTemplateById(col.templateId, customTemplates);

              return (
                <View key={col.id} style={styles.collectionBlock}>
                  <View
                    style={[
                      styles.collectionRow,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => setActiveCollection(col.id)}
                      style={styles.collectionMainTouch}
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
                          {colTemplate.shortLabel} • {colItemCount} item(ns)
                          {active ? ' • Ativa' : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.rowActions}>
                      <TouchableOpacity
                        testID={`edit-collection-${col.id}`}
                        onPress={() => handleStartEditCollection(col)}
                        style={[
                          styles.smallBtn,
                          {
                            backgroundColor: isEditing ? colors.primarySoft : colors.surface,
                            borderColor: isEditing ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.smallBtnText,
                            { color: isEditing ? colors.primary : colors.text },
                          ]}
                        >
                          {isEditing ? 'Fechar' : 'Editar'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        testID={`delete-collection-${col.id}`}
                        onPress={() => handleDeleteCollection(col)}
                        style={[
                          styles.smallBtn,
                          { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
                        ]}
                      >
                        <Text style={[styles.smallBtnText, { color: colors.danger }]}>
                          Excluir
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {isEditing ? (
                    <View
                      style={[
                        styles.editPanel,
                        { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                        Renomear coleção
                      </Text>
                      <TextInput
                        testID={`edit-collection-name-${col.id}`}
                        value={editColName}
                        onChangeText={setEditColName}
                        placeholder="Nome da coleção"
                        placeholderTextColor={colors.textMuted}
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                            color: colors.text,
                          },
                        ]}
                      />
                      <TextInput
                        value={editColDesc}
                        onChangeText={setEditColDesc}
                        placeholder="Descrição opcional"
                        placeholderTextColor={colors.textMuted}
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                            color: colors.text,
                          },
                        ]}
                      />

                      <TouchableOpacity
                        testID={`save-collection-edit-${col.id}`}
                        onPress={() => handleSaveCollectionEdit(col)}
                        style={[styles.createBtn, { backgroundColor: colors.primary }]}
                      >
                        <Text style={[styles.createBtnText, { color: colors.primaryText }]}>
                          Salvar Nome e Descrição
                        </Text>
                      </TouchableOpacity>

                      {/* Campos do Template */}
                      <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                        Campos do Template ({colTemplate.isNativePreset ? 'Preset Nativo' : 'Customizado'}):
                      </Text>
                      <View style={styles.chipsWrap}>
                        {colTemplate.fields.map((f) => (
                          <View
                            key={f.key}
                            style={[
                              styles.statChip,
                              styles.fieldChipRow,
                              { backgroundColor: colors.surface, borderColor: colors.border },
                            ]}
                          >
                            <Text style={[styles.statChipText, { color: colors.text }]}>
                              {f.label}
                            </Text>
                            {!colTemplate.isNativePreset && !f.required ? (
                              <TouchableOpacity
                                testID={`remove-tpl-field-${f.key}`}
                                onPress={() => handleRemoveFieldFromCustomTemplate(col, f.key)}
                              >
                                <Text style={[styles.removeX, { color: colors.danger }]}>×</Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ))}
                      </View>

                      <View style={styles.addFieldRow}>
                        <TextInput
                          testID={`add-tpl-field-input-${col.id}`}
                          value={newCustomFieldInput}
                          onChangeText={setNewCustomFieldInput}
                          placeholder="Novo(s) campo(s), ex: Raridade, Lote"
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.input,
                            styles.flex1,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                              color: colors.text,
                            },
                          ]}
                        />
                        <TouchableOpacity
                          testID={`add-tpl-field-btn-${col.id}`}
                          onPress={() => handleAddFieldToCustomTemplate(col)}
                          style={[
                            styles.smallBtn,
                            { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                          ]}
                        >
                          <Text style={[styles.smallBtnText, { color: colors.primary }]}>
                            + Campo
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {/* Criar Nova Coleção a partir dos 5 Presets Nativos */}
          <View
            style={[
              styles.box,
              surfaceBoxStyle,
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
                placeholder="Campos extras separados por vírgula (ex: Raridade, Série, Ano)"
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

            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 6 }}>
              <Text style={[styles.rankTitle, { color: colors.textSecondary }]}>
                Importar Template por Código (KATALOGO-TPL-v1:)
              </Text>
              <View style={styles.addFieldRow}>
                <TextInput
                  testID="import-template-code-input"
                  value={importTplCode}
                  onChangeText={setImportTplCode}
                  placeholder="Cole aqui o código KATALOGO-TPL-v1:..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    styles.flex1,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TouchableOpacity
                  testID="import-template-code-btn"
                  onPress={handleImportTemplateCode}
                  style={[
                    styles.smallBtn,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primary,
                      paddingVertical: 11,
                    },
                  ]}
                >
                  <Text style={[styles.smallBtnText, { color: colors.primary }]}>Importar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <CatalogPdfExportModal
        visible={pdfModalVisible}
        onClose={() => setPdfModalVisible(false)}
        collection={activeCollection}
        template={activeTemplate}
        items={activeItems}
      />
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  safeTransparent: { flex: 1, backgroundColor: 'transparent' },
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
  rowActionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  barsList: { gap: 8 },
  barItem: { gap: 4 },
  barLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barLabel: { fontSize: 12, fontWeight: '700', flex: 1 },
  barCount: { fontSize: 12, fontWeight: '800' },
  barTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  fieldChipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  removeX: { fontSize: 14, fontWeight: '900' },
  statChipText: { fontSize: 12, fontWeight: '700' },
  collectionBlock: { gap: 8 },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  collectionMainTouch: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  collectionInfo: { flex: 1, gap: 2 },
  collectionName: { fontSize: 14, fontWeight: '800' },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  editPanel: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  addFieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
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
