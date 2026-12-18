import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import { DuplicateAlertBanner } from '../../components/DuplicateAlertBanner';
import { DynamicItemForm } from '../../components/DynamicItemForm';
import { useApp } from '../../context/AppContext';
import { lookupBarcodeInCollection } from '../../services/ai/BarcodeLookupService';
import { VisionCatalogService } from '../../services/ai/VisionCatalogService';
import { processAndStoreImage } from '../../services/media/ImageStorageService';
import { useTheme } from '../../theme';
import {
  AcquisitionMetadata,
  CatalogItem,
  CustomFieldValue,
  DuplicateDetectionResult,
  ItemMediaAsset,
  ItemStatus,
} from '../../types/collection';
import { showAppAlert } from '../../utils/alert';
import { pickMultipleImageFilesOnWeb } from '../../utils/desktopPwa';
import { detectDuplicatesAndSimilars } from '../../utils/duplicateDetector';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeCustomFieldsForTemplate,
} from '../../utils/normalization';

type CheckAddMode = 'market' | 'single_photo' | 'batch';

export default function CheckAndAddScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    activeCollection,
    activeTemplate,
    activeItems,
    aiConfig,
    batchQueue,
    batchItems,
    batchProgress,
    upsertItem,
    bulkSaveItems,
  } = useApp();

  const [mode, setMode] = useState<CheckAddMode>('market');

  // --- Estado Modo 1: Consulta Relâmpago "Já Tenho?" (100% Offline) ---
  const [marketQuery, setMarketQuery] = useState('');
  const [marketBarcode, setMarketBarcode] = useState('');
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'market' | 'form'>('market');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeReport, setBarcodeReport] = useState<DuplicateDetectionResult | null>(null);
  const [barcodeSourceLabel, setBarcodeSourceLabel] = useState<string | undefined>(undefined);
  const [barcodeSuggestedFields, setBarcodeSuggestedFields] = useState<
    Record<string, CustomFieldValue>
  >({});

  // --- Estado Modo 2: Cadastro Único (Foto IA Vision / Manual) ---
  const [draftFields, setDraftFields] = useState<Record<string, CustomFieldValue>>({});
  const [draftStatus, setDraftStatus] = useState<ItemStatus>('in_collection');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [draftAcquisition, setDraftAcquisition] = useState<AcquisitionMetadata>({});
  const [draftMedia, setDraftMedia] = useState<ItemMediaAsset[]>([]);
  const [visionConfidence, setVisionConfidence] = useState<number | undefined>(undefined);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  // --- Estado Modo 3: Edição Inline na Fila em Lote ---
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [batchEditFields, setBatchEditFields] = useState<Record<string, CustomFieldValue>>({});
  const [batchEditBarcode, setBatchEditBarcode] = useState('');
  const [batchEditStatus, setBatchEditStatus] = useState<ItemStatus>('in_collection');

  const batchEditableFields = useMemo(() => {
    const priorityKeys = Array.from(
      new Set([
        ...activeTemplate.titleFieldKeys,
        ...activeTemplate.subtitleFieldKeys,
        ...activeTemplate.quickFacetKeys,
      ])
    );
    const prioritized = priorityKeys
      .map((k) => activeTemplate.fields.find((f) => f.key === k))
      .filter((f): f is NonNullable<typeof f> => Boolean(f && (f.type === 'text' || f.type === 'number')));
    if (prioritized.length > 0) return prioritized.slice(0, 5);
    return activeTemplate.fields
      .filter((f) => f.type === 'text' || f.type === 'number')
      .slice(0, 4);
  }, [activeTemplate]);

  const parseMarketQueryFields = (queryText: string): Record<string, CustomFieldValue> => {
    const q = queryText.trim();
    if (!q) return {};
    const primaryKey = activeTemplate.titleFieldKeys[0] || 'marca';
    const secondaryKey =
      activeTemplate.titleFieldKeys[2] || activeTemplate.titleFieldKeys[1] || 'sabor';
    const volumeMatch = q.match(/(\d{2,4})\s*ml/i);
    const cleaned = volumeMatch ? q.replace(volumeMatch[0], '').trim() : q;
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const candidateFields: Record<string, CustomFieldValue> = {
      ...(tokens[0] ? { [primaryKey]: tokens[0] } : { [primaryKey]: q }),
      ...(tokens.length > 1 ? { [secondaryKey]: tokens.slice(1).join(' ') } : {}),
    };
    if (volumeMatch) {
      candidateFields.volumeMl = Number(volumeMatch[1]);
    }
    return candidateFields;
  };

  const suggestedBrands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of activeItems) {
      const m = item.customFields.marca;
      if (typeof m === 'string' && m.trim()) {
        counts.set(m, (counts.get(m) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([brand]) => brand);
  }, [activeItems]);

  // Verificação instantânea offline no Modo Mercado conforme o usuário digita
  const marketTextReport = useMemo<DuplicateDetectionResult | null>(() => {
    const q = marketQuery.trim();
    if (!q) return null;
    const candidateFields = parseMarketQueryFields(q);
    return detectDuplicatesAndSimilars(
      { customFields: candidateFields },
      activeItems,
      activeTemplate
    );
  }, [marketQuery, activeItems, activeTemplate]);

  const activeMarketReport = barcodeReport || marketTextReport;

  const buildMarketPrefillFields = (): Record<string, CustomFieldValue> => {
    const fromText = parseMarketQueryFields(marketQuery);
    return normalizeCustomFieldsForTemplate(
      { ...fromText, ...barcodeSuggestedFields } as Record<string, unknown>,
      activeTemplate
    );
  };

  const handleMarketGoToAdd = () => {
    const prefilled = buildMarketPrefillFields();
    setDraftFields(prefilled);
    if (marketBarcode) setDraftBarcode(marketBarcode);
    setDraftStatus('in_collection');
    setMode('single_photo');
  };

  const handleMarketQuickWishlist = async () => {
    const prefilled = buildMarketPrefillFields();
    if (Object.keys(prefilled).length === 0 && !marketBarcode.trim()) {
      showAppAlert('Informe um item', 'Digite o nome/sabor ou escaneie o código antes de salvar na Wishlist.');
      return;
    }

    const now = new Date().toISOString();
    const displayTitle =
      buildItemDisplayTitle(prefilled, activeTemplate) ||
      marketQuery.trim() ||
      `Código ${marketBarcode}`;
    const wishlistItem: CatalogItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      collectionId: activeCollection.id,
      templateId: activeTemplate.id,
      displayTitle,
      status: 'wishlist',
      codigoBarras: marketBarcode.trim() || undefined,
      tags: ['wishlist', 'modo-mercado'],
      customFields: prefilled,
      media: [],
      searchTokens: [],
      createdAt: now,
      updatedAt: now,
    };
    wishlistItem.searchTokens = buildItemSearchTokens(wishlistItem, activeTemplate);
    await upsertItem(wishlistItem);

    setMarketQuery('');
    setMarketBarcode('');
    setBarcodeReport(null);
    setBarcodeSourceLabel(undefined);
    setBarcodeSuggestedFields({});
    showAppAlert('Salvo na Wishlist!', `"${wishlistItem.displayTitle}" adicionado à sua lista de desejos.`);
  };

  // Verificação anti-duplicata ao vivo enquanto preenche o formulário de cadastro
  const liveFormDuplicateReport = useMemo<DuplicateDetectionResult | null>(() => {
    const hasData =
      Object.values(draftFields).some((v) => v !== undefined && v !== '' && v !== null) ||
      Boolean(draftBarcode.trim()) ||
      draftMedia.length > 0;
    if (!hasData) return null;
    return detectDuplicatesAndSimilars(
      {
        codigoBarras: draftBarcode,
        sha256List: draftMedia.map((m) => m.sha256),
        customFields: draftFields,
      },
      activeItems,
      activeTemplate
    );
  }, [draftFields, draftBarcode, draftMedia, activeItems, activeTemplate]);

  const handleBarcodeLookup = async (code: string) => {
    setMarketBarcode(code);
    setBarcodeLoading(true);
    try {
      const res = await lookupBarcodeInCollection({
        rawBarcode: code,
        existingItems: activeItems,
        template: activeTemplate,
        allowOnlineFallback: aiConfig.enableOpenFoodFactsFallback,
      });
      setBarcodeReport(res.duplicateReport);
      setBarcodeSourceLabel(res.sourceLabel);

      if (res.suggestedFields && Object.keys(res.suggestedFields).length > 0) {
        setBarcodeSuggestedFields(res.suggestedFields);
        setDraftFields((prev) => ({ ...res.suggestedFields, ...prev }));
        setDraftBarcode(res.barcode);
      } else {
        setBarcodeSuggestedFields({});
      }
    } finally {
      setBarcodeLoading(false);
    }
  };

  const handlePickSinglePhoto = async (useCamera: boolean) => {
    try {
      let uri = '';
      let fileName = '';

      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showAppAlert('Permissão necessária', 'Autorize o acesso à câmera para fotografar o item.');
          return;
        }
        const shot = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.9,
        });
        if (shot.canceled || !shot.assets?.[0]?.uri) return;
        uri = shot.assets[0].uri;
        fileName = shot.assets[0].fileName || 'camera.jpg';
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && Platform.OS !== 'web') {
          showAppAlert('Permissão necessária', 'Autorize o acesso à galeria para escolher uma foto.');
          return;
        }
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.9,
        });
        if (picked.canceled || !picked.assets?.[0]?.uri) return;
        uri = picked.assets[0].uri;
        fileName = picked.assets[0].fileName || 'galeria.jpg';
      }

      setAnalyzingPhoto(true);
      const processed = await processAndStoreImage(uri, { isPrimary: true });
      setDraftMedia([processed.asset]);

      try {
        const extracted = await VisionCatalogService.analyzeItemPhoto({
          imageBase64: processed.visionBase64,
          mimeType: processed.asset.mimeType,
          template: activeTemplate,
          config: aiConfig,
          existingItems: activeItems,
          fileNameHint: fileName,
        });
        setDraftFields(extracted.customFields);
        if (extracted.codigoBarras) setDraftBarcode(extracted.codigoBarras);
        if (extracted.tags.length > 0) setDraftTags(extracted.tags);
        setVisionConfidence(extracted.confiancaIa);
      } catch (err) {
        showAppAlert(
          'IA Vision indisponível',
          `${
            err instanceof Error ? err.message : 'Erro ao consultar IA'
          }. A foto foi salva localmente; você pode preencher os campos manualmente.`
        );
      }
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const handleSaveSingleItem = async () => {
    const normalizedFields = normalizeCustomFieldsForTemplate(
      draftFields as Record<string, unknown>,
      activeTemplate
    );
    const hasRequired = activeTemplate.fields
      .filter((f) => f.required)
      .every((f) => {
        const v = normalizedFields[f.key];
        return v !== undefined && v !== null && v !== '';
      });

    if (!hasRequired) {
      showAppAlert(
        'Campos obrigatórios',
        'Preencha os campos marcados com * antes de salvar na prateleira.'
      );
      return;
    }

    setSavingItem(true);
    try {
      const now = new Date().toISOString();
      const displayTitle = buildItemDisplayTitle(normalizedFields, activeTemplate);
      const newItem: CatalogItem = {
        id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        collectionId: activeCollection.id,
        templateId: activeTemplate.id,
        displayTitle,
        status: draftStatus,
        codigoBarras: draftBarcode.trim() || undefined,
        tags: draftTags,
        confiancaIa: visionConfidence,
        aiProviderUsed: visionConfidence ? aiConfig.provider : undefined,
        customFields: normalizedFields,
        acquisition: draftAcquisition,
        media: draftMedia,
        searchTokens: [],
        createdAt: now,
        updatedAt: now,
      };
      newItem.searchTokens = buildItemSearchTokens(newItem, activeTemplate);
      await upsertItem(newItem);

      setDraftFields({});
      setDraftBarcode('');
      setDraftTags([]);
      setDraftAcquisition({});
      setDraftMedia([]);
      setVisionConfidence(undefined);
      showAppAlert('Salvo na coleção!', `"${newItem.displayTitle}" foi adicionado à prateleira.`);
    } finally {
      setSavingItem(false);
    }
  };

  const handlePickBatchPhotos = async () => {
    if (Platform.OS === 'web') {
      const files = await pickMultipleImageFilesOnWeb();
      if (files.length > 0) {
        batchQueue.enqueuePhotos(files);
      }
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAppAlert('Permissão necessária', 'Autorize o acesso à galeria para importar em lote.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets?.length) return;

    batchQueue.enqueuePhotos(
      picked.assets.map((asset, i) => ({
        uri: asset.uri,
        fileName: asset.fileName || `lote_${i + 1}.jpg`,
      }))
    );
  };

  const handleSaveApprovedBatch = async () => {
    const itemsToSave = batchQueue.buildApprovedCatalogItems(
      activeCollection.id,
      activeTemplate
    );
    if (itemsToSave.length === 0) {
      showAppAlert('Nenhum item aprovado', 'Marque ao menos um item na revisão para salvar.');
      return;
    }
    await bulkSaveItems(itemsToSave);
    batchQueue.clearCompletedOrAll(true);
    showAppAlert(
      'Importação concluída!',
      `${itemsToSave.length} ${itemsToSave.length === 1 ? 'item salvo' : 'itens salvos'} em "${activeCollection.name}".`
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.innerContainer}>
          <Text style={[styles.pageTitle, { color: colors.text }]}>
            Consulta Rápida & Cadastro IA
          </Text>
          <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>
            Coleção ativa: {activeCollection.name} ({activeItems.length} itens offline)
          </Text>

          {/* Controle Segmentado 3 Modos */}
          <View
            style={[
              styles.segmentedRow,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {[
              { id: 'market' as const, label: 'Já Tenho?' },
              { id: 'single_photo' as const, label: 'Foto IA' },
              { id: 'batch' as const, label: `Lote (${batchProgress.total})` },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  testID={`mode-tab-${tab.id}`}
                  onPress={() => setMode(tab.id)}
                  style={[
                    styles.segmentBtn,
                    { backgroundColor: active ? colors.primary : 'transparent' },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? colors.primaryText : colors.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* MODO 1: CONSULTA RELÂMPAGO NO SUPERMERCADO (100% OFFLINE) */}
          {mode === 'market' ? (
            <View style={styles.section}>
              <View
                style={[
                  styles.box,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Verificação Instantânea (100% Offline)
                </Text>
                <TextInput
                  testID="market-check-input"
                  value={marketQuery}
                  onChangeText={setMarketQuery}
                  placeholder="Digite marca, sabor ou volume (ex: Monster Ultra 473ml)"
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

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    testID="open-barcode-scanner-btn"
                    onPress={() => {
                      setScannerTarget('market');
                      setScannerVisible(true);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                  >
                    <Ionicons name="barcode-outline" size={18} color={colors.primaryText} />
                    <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                      Escanear Código de Barras
                    </Text>
                  </TouchableOpacity>
                </View>

                {barcodeLoading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.loadingText, { color: colors.textMuted }]}>
                      Consultando acervo local e OpenFoodFacts...
                    </Text>
                  </View>
                ) : null}

                {marketBarcode ? (
                  <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                    Código consultado: {marketBarcode}
                    {barcodeSourceLabel ? ` (${barcodeSourceLabel})` : ''}
                  </Text>
                ) : null}
              </View>

              <DuplicateAlertBanner
                report={activeMarketReport}
                template={activeTemplate}
                onSelectItem={(id) =>
                  router.push({ pathname: '/item/[id]', params: { id } })
                }
              />

              {activeMarketReport &&
              (activeMarketReport.verdict === 'not_found' ||
                activeMarketReport.verdict === 'similar_warning') ? (
                <View
                  style={[
                    styles.box,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                    Atalho rápido 1-toque do Modo Mercado:
                  </Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      testID="market-go-to-add-btn"
                      onPress={handleMarketGoToAdd}
                      style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                    >
                      <Ionicons name="camera-outline" size={16} color={colors.primaryText} />
                      <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                        Cadastrar com Foto IA
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      testID="market-quick-wishlist-btn"
                      onPress={handleMarketQuickWishlist}
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surfaceElevated, borderColor: colors.primary },
                      ]}
                    >
                      <Ionicons name="bookmark-outline" size={16} color={colors.primary} />
                      <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
                        + Salvar na Wishlist
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* MODO 2: CADASTRO INDIVIDUAL COM FOTO IA VISION */}
          {mode === 'single_photo' ? (
            <View style={styles.section}>
              <View
                style={[
                  styles.box,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Extração Automática por Foto ({aiConfig.provider.toUpperCase()})
                </Text>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    onPress={() => handlePickSinglePhoto(true)}
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.primaryText} />
                    <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                      Tirar Foto
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handlePickSinglePhoto(false)}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="images-outline" size={18} color={colors.text} />
                    <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                      Galeria
                    </Text>
                  </TouchableOpacity>
                </View>

                {analyzingPhoto ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                      Gerando thumbnail SHA-256 e analisando rótulo...
                    </Text>
                  </View>
                ) : null}

                {draftMedia[0] ? (
                  <View style={styles.previewRow}>
                    <Image
                      source={{ uri: draftMedia[0].thumbnailUri || draftMedia[0].uri }}
                      style={styles.previewThumb}
                    />
                    <View style={styles.previewInfo}>
                      <Text style={[styles.metaNote, { color: colors.text }]}>
                        SHA-256: {draftMedia[0].sha256.slice(0, 14)}...
                      </Text>
                      {visionConfidence !== undefined ? (
                        <Text style={[styles.metaNote, { color: colors.primary }]}>
                          Confiança IA: {Math.round(visionConfidence * 100)}%
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>

              <DuplicateAlertBanner
                report={liveFormDuplicateReport}
                template={activeTemplate}
                onSelectItem={(id) =>
                  router.push({ pathname: '/item/[id]', params: { id } })
                }
              />

              <View
                style={[
                  styles.box,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <DynamicItemForm
                  template={activeTemplate}
                  customFields={draftFields}
                  onChangeField={(key, value) =>
                    setDraftFields((prev) => ({ ...prev, [key]: value }))
                  }
                  status={draftStatus}
                  onChangeStatus={setDraftStatus}
                  codigoBarras={draftBarcode}
                  onChangeBarcode={setDraftBarcode}
                  acquisition={draftAcquisition}
                  onChangeAcquisition={(patch) =>
                    setDraftAcquisition((prev) => ({ ...prev, ...patch }))
                  }
                  suggestedBrands={suggestedBrands}
                  onOpenBarcodeScanner={() => {
                    setScannerTarget('form');
                    setScannerVisible(true);
                  }}
                />

                <TouchableOpacity
                  testID="save-catalog-item-btn"
                  disabled={savingItem}
                  onPress={handleSaveSingleItem}
                  style={[styles.saveFullBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                    {savingItem ? 'Salvando...' : 'Salvar na Prateleira'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* MODO 3: IMPORTAÇÃO EM LOTE (170+ FOTOS) */}
          {mode === 'batch' ? (
            <View style={styles.section}>
              <View
                style={[
                  styles.box,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Importação em Lote (Migração de Fotos)
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Selecione dezenas de fotos de uma vez. O Katalogo gera thumbnails, deduplica por
                  hash SHA-256, respeita rate-limits ({aiConfig.batchDelayMs}ms) e prepara revisão
                  rápida.
                </Text>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    testID="batch-pick-btn"
                    onPress={handlePickBatchPhotos}
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                  >
                    <Ionicons name="albums-outline" size={18} color={colors.primaryText} />
                    <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                      Selecionar Fotos
                    </Text>
                  </TouchableOpacity>

                  {batchProgress.total > 0 ? (
                    <TouchableOpacity
                      onPress={() => {
                        if (batchProgress.isRunning && !batchProgress.isPaused) {
                          batchQueue.pause();
                        } else {
                          batchQueue.start({
                            collectionId: activeCollection.id,
                            template: activeTemplate,
                            config: aiConfig,
                            existingItems: activeItems,
                          });
                        }
                      }}
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                        {batchProgress.isRunning && !batchProgress.isPaused
                          ? 'Pausar Fila'
                          : 'Processar Fila'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {batchProgress.total > 0 ? (
                  <View style={styles.batchStatsRow}>
                    <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                      Progresso: {batchProgress.completed}/{batchProgress.total} • Prontos:{' '}
                      {batchProgress.readyForReview} • Aprovados: {batchProgress.approved} •
                      Duplicatas: {batchProgress.duplicatesFlagged} • Erros: {batchProgress.errors}
                    </Text>

                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        onPress={() => batchQueue.approveAllNonDuplicates()}
                        style={[
                          styles.secondaryBtn,
                          { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
                          Aprovar Não-Duplicados
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handleSaveApprovedBatch}
                        style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                      >
                        <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                          Salvar Aprovados ({batchProgress.approved})
                        </Text>
                      </TouchableOpacity>

                      {batchProgress.errors > 0 ? (
                        <TouchableOpacity
                          onPress={() =>
                            batchQueue.retryFailed({
                              collectionId: activeCollection.id,
                              template: activeTemplate,
                              config: aiConfig,
                              existingItems: activeItems,
                            })
                          }
                          style={[
                            styles.secondaryBtn,
                            { borderColor: colors.warning, backgroundColor: colors.surfaceElevated },
                          ]}
                        >
                          <Text style={[styles.secondaryBtnText, { color: colors.warning }]}>
                            Retentar Erros ({batchProgress.errors})
                          </Text>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        onPress={() => {
                          setEditingBatchId(null);
                          batchQueue.clearCompletedOrAll(false);
                        }}
                        style={[
                          styles.secondaryBtn,
                          { borderColor: colors.border, backgroundColor: colors.surfaceElevated },
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>
                          Limpar Fila
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
              </View>

              {batchItems.map((qItem) => {
                const isEditing = editingBatchId === qItem.queueId;
                return (
                  <View
                    key={qItem.queueId}
                    style={[
                      styles.batchCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Image
                      source={{
                        uri: qItem.mediaAsset?.thumbnailUri || qItem.sourceUri,
                      }}
                      style={styles.batchThumb}
                    />
                    <View style={styles.batchBody}>
                      <Text style={[styles.batchTitle, { color: colors.text }]} numberOfLines={1}>
                        {buildItemDisplayTitle(qItem.draftFields, activeTemplate) ||
                          qItem.fileName ||
                          'Aguardando análise'}
                      </Text>
                      <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                        Status: {qItem.status}
                        {qItem.extracted?.confiancaIa
                          ? ` • IA ${Math.round(qItem.extracted.confiancaIa * 100)}%`
                          : ''}
                      </Text>
                      {qItem.duplicateReport && qItem.duplicateReport.verdict !== 'not_found' ? (
                        <Text style={[styles.metaNote, { color: colors.warning }]}>
                          {qItem.duplicateReport.headline}
                        </Text>
                      ) : null}
                      {qItem.errorMessage ? (
                        <Text style={[styles.metaNote, { color: colors.danger }]}>
                          {qItem.errorMessage}
                        </Text>
                      ) : null}

                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          onPress={() =>
                            batchQueue.updateDraftItem(qItem.queueId, {
                              approved: !qItem.approved,
                            })
                          }
                          style={[
                            styles.smallBtn,
                            {
                              backgroundColor: qItem.approved
                                ? colors.primarySoft
                                : colors.surfaceElevated,
                              borderColor: qItem.approved ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.smallBtnText,
                              { color: qItem.approved ? colors.primary : colors.text },
                            ]}
                          >
                            {qItem.approved ? '✓ Aprovado' : 'Aprovar'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          testID={`batch-edit-${qItem.queueId}`}
                          onPress={() => {
                            if (isEditing) {
                              setEditingBatchId(null);
                            } else {
                              setEditingBatchId(qItem.queueId);
                              setBatchEditFields({ ...qItem.draftFields });
                              setBatchEditBarcode(qItem.draftBarcode || '');
                              setBatchEditStatus(qItem.draftStatus || 'in_collection');
                            }
                          }}
                          style={[
                            styles.smallBtn,
                            {
                              backgroundColor: isEditing
                                ? colors.primarySoft
                                : colors.surfaceElevated,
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
                          onPress={() => batchQueue.toggleSkip(qItem.queueId)}
                          style={[
                            styles.smallBtn,
                            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.smallBtnText, { color: colors.textMuted }]}>
                            {qItem.status === 'skipped' ? 'Reativar' : 'Pular'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {isEditing ? (
                        <View
                          style={[
                            styles.inlineEditBox,
                            {
                              backgroundColor: colors.surfaceElevated,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          {batchEditableFields.map((field) => {
                            const val = batchEditFields[field.key];
                            const strVal =
                              val === undefined || val === null ? '' : String(val);
                            return (
                              <View key={field.key} style={styles.inlineFieldWrap}>
                                <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                                  {field.label}
                                </Text>
                                <TextInput
                                  testID={`batch-field-${qItem.queueId}-${field.key}`}
                                  value={strVal}
                                  onChangeText={(txt) =>
                                    setBatchEditFields((prev) => ({
                                      ...prev,
                                      [field.key]:
                                        field.type === 'number'
                                          ? txt === ''
                                            ? undefined
                                            : Number(txt.replace(',', '.')) || txt
                                          : txt,
                                    }))
                                  }
                                  keyboardType={
                                    field.type === 'number' ? 'numeric' : 'default'
                                  }
                                  placeholder={field.placeholder || field.label}
                                  placeholderTextColor={colors.textMuted}
                                  style={[
                                    styles.inlineInput,
                                    {
                                      backgroundColor: colors.surface,
                                      borderColor: colors.border,
                                      color: colors.text,
                                    },
                                  ]}
                                />
                              </View>
                            );
                          })}

                          <View style={styles.inlineFieldWrap}>
                            <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                              Código de Barras (EAN/UPC)
                            </Text>
                            <TextInput
                              value={batchEditBarcode}
                              onChangeText={setBatchEditBarcode}
                              placeholder="Opcional"
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.inlineInput,
                                {
                                  backgroundColor: colors.surface,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                          </View>

                          <View style={styles.actionRow}>
                            {(
                              [
                                { id: 'in_collection', label: 'Na Coleção' },
                                { id: 'wishlist', label: 'Wishlist' },
                                { id: 'duplicate_trade', label: 'Repetida' },
                              ] as const
                            ).map((st) => {
                              const activeSt = batchEditStatus === st.id;
                              return (
                                <TouchableOpacity
                                  key={st.id}
                                  onPress={() => setBatchEditStatus(st.id)}
                                  style={[
                                    styles.smallBtn,
                                    {
                                      backgroundColor: activeSt
                                        ? colors.primarySoft
                                        : colors.surface,
                                      borderColor: activeSt ? colors.primary : colors.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.smallBtnText,
                                      { color: activeSt ? colors.primary : colors.textSecondary },
                                    ]}
                                  >
                                    {st.label}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>

                          <TouchableOpacity
                            testID={`batch-save-edit-${qItem.queueId}`}
                            onPress={() => {
                              batchQueue.updateDraftItem(
                                qItem.queueId,
                                {
                                  customFields: batchEditFields,
                                  codigoBarras: batchEditBarcode,
                                  status: batchEditStatus,
                                },
                                activeTemplate,
                                activeItems
                              );
                              setEditingBatchId(null);
                            }}
                            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                          >
                            <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                              Aplicar Alterações
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <BarcodeScannerModal
        visible={scannerVisible}
        onClose={() => setScannerVisible(false)}
        onBarcodeDetected={(code) => {
          if (scannerTarget === 'form') {
            setDraftBarcode(code);
          } else {
            handleBarcodeLookup(code);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  innerContainer: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 12 },
  pageTitle: { fontSize: 22, fontWeight: '800' },
  pageSubtitle: { fontSize: 13 },
  segmentedRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '800' },
  section: { gap: 12 },
  box: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  boxTitle: { fontSize: 16, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  saveFullBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 12, fontWeight: '600' },
  metaNote: { fontSize: 12 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  previewThumb: { width: 64, height: 64, borderRadius: 10 },
  previewInfo: { flex: 1, gap: 2 },
  batchStatsRow: { gap: 8 },
  batchCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 10,
  },
  batchThumb: { width: 72, height: 72, borderRadius: 8 },
  batchBody: { flex: 1, gap: 4 },
  batchTitle: { fontSize: 14, fontWeight: '800' },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  inlineEditBox: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  inlineFieldWrap: { gap: 4 },
  inlineInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
});
