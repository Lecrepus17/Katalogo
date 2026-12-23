import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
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
import { AtmosphericBackground } from '../../components/AtmosphericBackground';
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import { DuplicateAlertBanner } from '../../components/DuplicateAlertBanner';
import { DynamicItemForm } from '../../components/DynamicItemForm';
import { ImageViewerItem, ImageViewerModal } from '../../components/ImageViewerModal';
import { useApp } from '../../context/AppContext';
import { lookupBarcodeInCollection } from '../../services/ai/BarcodeLookupService';
import { VisionCatalogService } from '../../services/ai/VisionCatalogService';
import {
  processAndStoreImage,
  readStoredMediaBase64,
} from '../../services/media/ImageStorageService';
import { startVoiceSearch } from '../../services/voice/VoiceSearchService';
import { getVisualSurfaceStyle, useTheme } from '../../theme';
import { BatchQueueItemStatus } from '../../types/ai';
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
import { triggerDuplicateVerdictHaptic } from '../../utils/haptics';
import { useKeepScreenAwake } from '../../utils/keepAwake';
import { alertPermissionDenied } from '../../utils/permissions';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeCustomFieldsForTemplate,
} from '../../utils/normalization';

type CheckAddMode = 'market' | 'single_photo' | 'batch';
type VisionUiState = 'idle' | 'analyzing' | 'success' | 'fallback_offline' | 'error';

interface VisionUiMeta {
  filledCount: number;
  confidence?: number;
  note?: string;
  base64?: string;
  fileName?: string;
}

function getBatchStatusPresentation(
  status: BatchQueueItemStatus,
  colors: ReturnType<typeof useTheme>['colors']
): { label: string; color: string; bg: string } {
  switch (status) {
    case 'queued':
      return {
        label: 'Aguardando análise',
        color: colors.textSecondary,
        bg: colors.surfaceElevated,
      };
    case 'hashing':
      return {
        label: 'Preparando foto...',
        color: colors.info,
        bg: colors.infoSoft,
      };
    case 'analyzing':
      return {
        label: 'Analisando com IA...',
        color: colors.info,
        bg: colors.infoSoft,
      };
    case 'ready_for_review':
      return {
        label: '✓ Análise concluída',
        color: colors.success,
        bg: colors.successSoft,
      };
    case 'duplicate_detected':
      return {
        label: '⚠️ Já existe na coleção',
        color: colors.warning,
        bg: colors.warningSoft,
      };
    case 'approved':
      return {
        label: '✓ Pronto para salvar',
        color: colors.primary,
        bg: colors.primarySoft,
      };
    case 'skipped':
      return {
        label: 'Ignorado',
        color: colors.textMuted,
        bg: colors.surfaceElevated,
      };
    case 'error':
      return {
        label: '✗ Falha na análise',
        color: colors.danger,
        bg: colors.dangerSoft,
      };
  }
}

export default function CheckAndAddScreen() {
  const router = useRouter();
  const { colors, isDark, visualStyle } = useTheme();
  const surfaceBoxStyle = getVisualSurfaceStyle(visualStyle, colors, isDark, 'box');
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

  // --- Estado Modo 1: Consulta Relâmpago "Já Tenho?" ---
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
  const [marketPhotoLoading, setMarketPhotoLoading] = useState(false);
  const [marketPhotoReport, setMarketPhotoReport] = useState<DuplicateDetectionResult | null>(null);
  const [marketPhotoFields, setMarketPhotoFields] = useState<Record<string, CustomFieldValue>>({});
  const [marketPhotoBarcode, setMarketPhotoBarcode] = useState('');
  const [marketPhotoMedia, setMarketPhotoMedia] = useState<ItemMediaAsset[]>([]);
  const [marketPhotoStatus, setMarketPhotoStatus] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');
  const stopVoiceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
    };
  }, []);

  const handleToggleVoiceSearch = async () => {
    if (voiceListening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      setVoiceListening(false);
      setVoiceHint('');
      return;
    }

    setVoiceHint('Preparando microfone...');
    const stop = await startVoiceSearch({
      onStart: () => {
        setVoiceListening(true);
        setVoiceHint('Ouvindo... fale marca, sabor ou volume.');
      },
      onPartial: (text) => {
        setMarketQuery(text);
      },
      onResult: (text) => {
        setMarketQuery(text);
        if (marketPhotoReport) setMarketPhotoReport(null);
        setVoiceHint(`Busca por voz: "${text}"`);
      },
      onError: (msg) => {
        setVoiceListening(false);
        setVoiceHint(msg);
      },
      onEnd: () => {
        setVoiceListening(false);
        stopVoiceRef.current = null;
      },
    });
    stopVoiceRef.current = stop;
  };

  // --- Estado Modo 2: Cadastro Único (Adicionar Foto + IA) ---
  const [draftFields, setDraftFields] = useState<Record<string, CustomFieldValue>>({});
  const [draftStatus, setDraftStatus] = useState<ItemStatus>('in_collection');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [draftAcquisition, setDraftAcquisition] = useState<AcquisitionMetadata>({});
  const [draftMedia, setDraftMedia] = useState<ItemMediaAsset[]>([]);
  const [visionConfidence, setVisionConfidence] = useState<number | undefined>(undefined);
  const [visionState, setVisionState] = useState<VisionUiState>('idle');
  const [visionMeta, setVisionMeta] = useState<VisionUiMeta | null>(null);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  // --- Estado Modo 3: Edição Inline na Fila em Lote ---
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [batchEditFields, setBatchEditFields] = useState<Record<string, CustomFieldValue>>({});
  const [batchEditBarcode, setBatchEditBarcode] = useState('');
  const [batchEditStatus, setBatchEditStatus] = useState<ItemStatus>('in_collection');

  // --- Visualizador de Fotos em Tela Cheia ---
  const [viewerState, setViewerState] = useState<{
    visible: boolean;
    images: ImageViewerItem[];
    initialIndex: number;
    title?: string;
  }>({ visible: false, images: [], initialIndex: 0 });

  const openViewer = (images: ImageViewerItem[], initialIndex = 0, title?: string) => {
    const valid = images.filter((i) => Boolean(i.uri));
    if (valid.length === 0) return;
    setViewerState({ visible: true, images: valid, initialIndex, title });
  };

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
      .filter((f): f is NonNullable<typeof f> =>
        Boolean(f && (f.type === 'text' || f.type === 'number'))
      );
    if (prioritized.length > 0) return prioritized.slice(0, 5);
    return activeTemplate.fields
      .filter((f) => f.type === 'text' || f.type === 'number')
      .slice(0, 4);
  }, [activeTemplate]);

  const queuedCount = useMemo(
    () => batchItems.filter((item) => item.status === 'queued').length,
    [batchItems]
  );
  const progressPercent = useMemo(() => {
    if (batchProgress.total === 0) return 0;
    return Math.min(100, Math.round((batchProgress.completed / batchProgress.total) * 100));
  }, [batchProgress.completed, batchProgress.total]);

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

  const activeMarketReport = marketPhotoReport || barcodeReport || marketTextReport;

  const buildMarketPrefillFields = (): Record<string, CustomFieldValue> => {
    const fromText = parseMarketQueryFields(marketQuery);
    return normalizeCustomFieldsForTemplate(
      { ...fromText, ...barcodeSuggestedFields, ...marketPhotoFields } as Record<string, unknown>,
      activeTemplate
    );
  };

  const handleMarketGoToAdd = () => {
    const prefilled = buildMarketPrefillFields();
    setDraftFields(prefilled);
    if (marketPhotoBarcode || marketBarcode) {
      setDraftBarcode(marketPhotoBarcode || marketBarcode);
    }
    if (marketPhotoMedia.length > 0) {
      setDraftMedia(marketPhotoMedia);
      setVisionState(Object.keys(marketPhotoFields).length > 0 ? 'success' : 'idle');
      setVisionMeta({
        filledCount: Object.keys(marketPhotoFields).length,
      });
    }
    setDraftStatus('in_collection');
    setMode('single_photo');
  };

  const handleMarketQuickCheckPhoto = async (useCamera: boolean) => {
    try {
      let uri = '';
      let fileName = '';
      let sourceWidth: number | undefined;
      let sourceHeight: number | undefined;

      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          alertPermissionDenied({
            title: 'Permissão necessária',
            message: 'Autorize a câmera para checar o item por foto.',
            canAskAgain: perm.canAskAgain,
          });
          return;
        }
        const shot = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 1,
        });
        if (shot.canceled || !shot.assets?.[0]?.uri) return;
        uri = shot.assets[0].uri;
        fileName = shot.assets[0].fileName || 'camera.jpg';
        sourceWidth = shot.assets[0].width;
        sourceHeight = shot.assets[0].height;
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && Platform.OS !== 'web') {
          alertPermissionDenied({
            title: 'Permissão necessária',
            message: 'Autorize a galeria para escolher a foto do item.',
            canAskAgain: perm.canAskAgain,
          });
          return;
        }
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 1,
        });
        if (picked.canceled || !picked.assets?.[0]?.uri) return;
        uri = picked.assets[0].uri;
        fileName = picked.assets[0].fileName || 'galeria.jpg';
        sourceWidth = picked.assets[0].width;
        sourceHeight = picked.assets[0].height;
      }

      setMarketPhotoLoading(true);
      setMarketPhotoStatus('Analisando foto e comparando com sua coleção...');
      const processed = await processAndStoreImage(uri, {
        isPrimary: true,
        sourceWidth,
        sourceHeight,
      });
      setMarketPhotoMedia([processed.asset]);

      const extracted = await VisionCatalogService.analyzeItemPhoto({
        imageBase64: processed.visionBase64,
        mimeType: processed.asset.mimeType,
        template: activeTemplate,
        config: aiConfig,
        existingItems: activeItems,
        fileNameHint: fileName,
      });

      const report = detectDuplicatesAndSimilars(
        {
          sha256List: [processed.asset.sha256],
          codigoBarras: extracted.codigoBarras,
          customFields: extracted.customFields,
        },
        activeItems,
        activeTemplate
      );

      setMarketPhotoFields(extracted.customFields || {});
      setMarketPhotoBarcode(extracted.codigoBarras || '');
      setMarketPhotoReport(report);
      const summary = buildItemDisplayTitle(extracted.customFields || {}, activeTemplate);
      setMarketPhotoStatus(
        summary
          ? `Identificado pela foto: ${summary}`
          : 'Foto analisada. Se a IA não leu o rótulo, digite o nome ou adicione manualmente.'
      );
      triggerDuplicateVerdictHaptic(report.verdict);
    } catch (err) {
      setMarketPhotoStatus(
        err instanceof Error ? err.message : 'Não foi possível checar a foto agora.'
      );
    } finally {
      setMarketPhotoLoading(false);
    }
  };

  const handleMarketQuickWishlist = async () => {
    const prefilled = buildMarketPrefillFields();
    if (Object.keys(prefilled).length === 0 && !marketBarcode.trim()) {
      showAppAlert(
        'Informe um item',
        'Digite o nome/sabor ou escaneie o código antes de salvar na Wishlist.'
      );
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
    setMarketPhotoReport(null);
    setMarketPhotoFields({});
    setMarketPhotoBarcode('');
    setMarketPhotoMedia([]);
    setMarketPhotoStatus('');
    showAppAlert(
      'Salvo na Wishlist!',
      `"${wishlistItem.displayTitle}" foi adicionado à sua lista de desejos.`
    );
  };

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
      setMarketPhotoReport(null);
      triggerDuplicateVerdictHaptic(res.duplicateReport.verdict);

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

  const runSinglePhotoAnalysis = async (params: {
    base64: string;
    mimeType: string;
    fileName?: string;
  }) => {
    setAnalyzingPhoto(true);
    setVisionState('analyzing');
    try {
      const extracted = await VisionCatalogService.analyzeItemPhoto({
        imageBase64: params.base64,
        mimeType: params.mimeType,
        template: activeTemplate,
        config: aiConfig,
        existingItems: activeItems,
        fileNameHint: params.fileName,
      });

      const filledCount = Object.values(extracted.customFields || {}).filter(
        (v) => v !== undefined && v !== null && v !== ''
      ).length;
      const isOfflineFallback = Boolean(
        extracted.providerUsed === 'offline' && extracted.fallbackUsed
      );

      if (filledCount > 0) {
        setDraftFields(extracted.customFields);
      }
      if (extracted.codigoBarras) setDraftBarcode(extracted.codigoBarras);
      if (extracted.tags.length > 0) setDraftTags(extracted.tags);
      setVisionConfidence(extracted.confiancaIa > 0 ? extracted.confiancaIa : undefined);

      if (isOfflineFallback || (extracted.providerUsed === 'offline' && filledCount === 0)) {
        setVisionState('fallback_offline');
        setVisionMeta({
          filledCount,
          confidence: extracted.confiancaIa > 0 ? extracted.confiancaIa : undefined,
          note:
            extracted.notes ||
            'A IA não respondeu agora. A foto foi salva; tente novamente ou preencha abaixo.',
          base64: params.base64,
          fileName: params.fileName,
        });
      } else {
        setVisionState('success');
        setVisionMeta({
          filledCount,
          confidence: extracted.confiancaIa > 0 ? extracted.confiancaIa : undefined,
          note: extracted.notes,
          base64: params.base64,
          fileName: params.fileName,
        });
      }
    } catch (err) {
      setVisionState('error');
      setVisionMeta({
        filledCount: 0,
        note: err instanceof Error ? err.message : 'Não foi possível consultar a IA agora.',
        base64: params.base64,
        fileName: params.fileName,
      });
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const handlePickSinglePhoto = async (useCamera: boolean) => {
    try {
      let uri = '';
      let fileName = '';
      let sourceWidth: number | undefined;
      let sourceHeight: number | undefined;

      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          alertPermissionDenied({
            title: 'Permissão necessária',
            message: 'Autorize o acesso à câmera para fotografar o item.',
            canAskAgain: perm.canAskAgain,
          });
          return;
        }
        const shot = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 1,
        });
        if (shot.canceled || !shot.assets?.[0]?.uri) return;
        uri = shot.assets[0].uri;
        fileName = shot.assets[0].fileName || 'camera.jpg';
        sourceWidth = shot.assets[0].width;
        sourceHeight = shot.assets[0].height;
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && Platform.OS !== 'web') {
          alertPermissionDenied({
            title: 'Permissão necessária',
            message: 'Autorize o acesso à galeria para escolher uma foto.',
            canAskAgain: perm.canAskAgain,
          });
          return;
        }
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 1,
        });
        if (picked.canceled || !picked.assets?.[0]?.uri) return;
        uri = picked.assets[0].uri;
        fileName = picked.assets[0].fileName || 'galeria.jpg';
        sourceWidth = picked.assets[0].width;
        sourceHeight = picked.assets[0].height;
      }

      setAnalyzingPhoto(true);
      setVisionState('analyzing');
      const processed = await processAndStoreImage(uri, {
        isPrimary: true,
        sourceWidth,
        sourceHeight,
      });
      setDraftMedia([processed.asset]);

      await runSinglePhotoAnalysis({
        base64: processed.visionBase64,
        mimeType: processed.asset.mimeType,
        fileName,
      });
    } catch (err) {
      setAnalyzingPhoto(false);
      setVisionState('error');
      setVisionMeta({
        filledCount: 0,
        note: err instanceof Error ? err.message : 'Erro ao processar a foto selecionada.',
      });
    }
  };

  const handleRetrySinglePhotoAnalysis = async () => {
    const activeAsset = draftMedia[0];
    if (!activeAsset) return;
    const base64 = visionMeta?.base64 || (await readStoredMediaBase64(activeAsset));
    if (!base64) {
      showAppAlert('Foto indisponível', 'Escolha a foto novamente para reanalisar.');
      return;
    }
    await runSinglePhotoAnalysis({
      base64,
      mimeType: activeAsset.mimeType || 'image/jpeg',
      fileName: visionMeta?.fileName,
    });
  };

  const handleRemoveSinglePhoto = () => {
    setDraftMedia([]);
    setVisionConfidence(undefined);
    setVisionState('idle');
    setVisionMeta(null);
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
        aiProviderUsed: visionState === 'success' ? aiConfig.provider : undefined,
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
      setVisionState('idle');
      setVisionMeta(null);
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
      alertPermissionDenied({
        title: 'Permissão necessária',
        message: 'Autorize o acesso à galeria para importar em lote.',
        canAskAgain: perm.canAskAgain,
      });
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 1,
    });
    if (picked.canceled || !picked.assets?.length) return;

    batchQueue.enqueuePhotos(
      picked.assets.map((asset, i) => ({
        uri: asset.uri,
        fileName: asset.fileName || `lote_${i + 1}.jpg`,
        width: asset.width,
        height: asset.height,
      }))
    );
  };

  const handleSaveApprovedBatch = async () => {
    const itemsToSave = batchQueue.buildApprovedCatalogItems(
      activeCollection.id,
      activeTemplate
    );
    if (itemsToSave.length === 0) {
      showAppAlert(
        'Nenhum item selecionado',
        'Toque em "Selecionar" nos itens prontos ou em "Selecionar Prontos" antes de salvar.'
      );
      return;
    }
    await bulkSaveItems(itemsToSave);
    batchQueue.clearCompletedOrAll(true);
    showAppAlert(
      'Importação concluída!',
      `${itemsToSave.length} ${itemsToSave.length === 1 ? 'item salvo' : 'itens salvos'} em "${activeCollection.name}".`
    );
  };

  const isBatchBusy = batchProgress.isRunning && !batchProgress.isPaused;
  useKeepScreenAwake(isBatchBusy, 'katalogo-batch-import');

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
              Catalogar & Consulta Rápida
            </Text>
          <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>
            Coleção ativa: {activeCollection.name} ({activeItems.length} itens salvos)
          </Text>

          {/* Controle Segmentado 3 Modos */}
          <View
            style={[
              styles.segmentedRow,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {[
              { id: 'market' as const, label: 'Já Tenho?', icon: 'search-outline' as const },
              {
                id: 'single_photo' as const,
                label: 'Adicionar Foto',
                icon: 'camera-outline' as const,
              },
              {
                id: 'batch' as const,
                label: `Lote (${batchProgress.total})`,
                icon: 'albums-outline' as const,
              },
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
                  <Ionicons
                    name={tab.icon}
                    size={15}
                    color={active ? colors.primaryText : colors.textSecondary}
                  />
                  <Text
                    numberOfLines={1}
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

          {/* MODO 1: CONSULTA RELÂMPAGO NO SUPERMERCADO */}
          {mode === 'market' ? (
            <View style={styles.section}>
              <View
                style={[
                  styles.box,
                  surfaceBoxStyle,
                ]}
              >
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Verificação Instantânea (Offline)
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Digite o nome ou escaneie o código de barras para saber se já está na sua
                  coleção.
                </Text>
                <TextInput
                  testID="market-check-input"
                  value={marketQuery}
                  onChangeText={(txt) => {
                    setMarketQuery(txt);
                    if (marketPhotoReport) setMarketPhotoReport(null);
                  }}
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
                      Escanear Código
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    testID="market-camera-check-btn"
                    disabled={marketPhotoLoading}
                    onPress={() => handleMarketQuickCheckPhoto(true)}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.primary },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={16} color={colors.primary} />
                    <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
                      Foto (IA)
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    testID="market-gallery-check-btn"
                    disabled={marketPhotoLoading}
                    onPress={() => handleMarketQuickCheckPhoto(false)}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="images-outline" size={16} color={colors.text} />
                    <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                      Galeria
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    testID="market-voice-search-btn"
                    onPress={handleToggleVoiceSearch}
                    accessibilityLabel={
                      voiceListening ? 'Parar busca por voz' : 'Buscar por voz'
                    }
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: voiceListening
                          ? colors.dangerSoft
                          : colors.surfaceElevated,
                        borderColor: voiceListening ? colors.danger : colors.primary,
                      },
                    ]}
                  >
                    <Ionicons
                      name={voiceListening ? 'stop-circle-outline' : 'mic-outline'}
                      size={16}
                      color={voiceListening ? colors.danger : colors.primary}
                    />
                    <Text
                      style={[
                        styles.secondaryBtnText,
                        { color: voiceListening ? colors.danger : colors.primary },
                      ]}
                    >
                      {voiceListening ? 'Parar' : 'Voz'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {voiceHint ? (
                  <Text
                    testID="market-voice-hint"
                    style={[
                      styles.metaNote,
                      { color: voiceListening ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {voiceHint}
                  </Text>
                ) : null}

                {marketPhotoLoading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.loadingText, { color: colors.textMuted }]}>
                      Identificando lata pela foto...
                    </Text>
                  </View>
                ) : marketPhotoStatus ? (
                  <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                    {marketPhotoStatus}
                  </Text>
                ) : null}

                {barcodeLoading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.loadingText, { color: colors.textMuted }]}>
                      Consultando coleção e base de produtos...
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
                    surfaceBoxStyle,
                  ]}
                >
                  <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                    Próximo passo rápido:
                  </Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      testID="market-go-to-add-btn"
                      onPress={handleMarketGoToAdd}
                      style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                    >
                      <Ionicons name="camera-outline" size={16} color={colors.primaryText} />
                      <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                        Adicionar com Foto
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

          {/* MODO 2: CADASTRO INDIVIDUAL COM FOTO IA */}
          {mode === 'single_photo' ? (
            <View style={styles.section}>
              <View
                style={[
                  styles.box,
                  surfaceBoxStyle,
                ]}
              >
                <View style={styles.stepHeaderRow}>
                  <View style={[styles.stepBadge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.stepBadgeText, { color: colors.primary }]}>1</Text>
                  </View>
                  <View style={styles.flex1}>
                    <Text style={[styles.boxTitle, { color: colors.text }]}>
                      Adicionar com Foto IA
                    </Text>
                    <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                      Fotografe ou escolha uma foto para preencher os dados automaticamente.
                    </Text>
                  </View>
                </View>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    testID="single-take-photo-btn"
                    disabled={analyzingPhoto}
                    onPress={() => handlePickSinglePhoto(true)}
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.primaryText} />
                    <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                      Tirar Foto
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    testID="single-pick-gallery-btn"
                    disabled={analyzingPhoto}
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
                  <View
                    style={[
                      styles.statusCallout,
                      { backgroundColor: colors.infoSoft, borderColor: colors.info },
                    ]}
                  >
                    <View style={styles.loadingRow}>
                      <ActivityIndicator color={colors.info} />
                      <Text style={[styles.loadingText, { color: colors.info }]}>
                        Salvando foto em alta qualidade e identificando rótulo...
                      </Text>
                    </View>
                  </View>
                ) : null}

                {draftMedia[0] ? (
                  <View style={styles.previewRow}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() =>
                        openViewer(
                          [
                            {
                              uri: draftMedia[0].uri || draftMedia[0].thumbnailUri,
                              label: 'Pré-visualização',
                            },
                          ],
                          0,
                          buildItemDisplayTitle(draftFields, activeTemplate) || 'Foto selecionada'
                        )
                      }
                    >
                      <Image
                        source={{ uri: draftMedia[0].thumbnailUri || draftMedia[0].uri }}
                        style={[
                          styles.previewThumbPortrait,
                          { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                        ]}
                        resizeMode="contain"
                      />
                    </TouchableOpacity>

                    <View style={styles.previewInfo}>
                      {visionState === 'success' ? (
                        <View
                          testID="single-ai-status-success"
                          style={[
                            styles.statusCallout,
                            { backgroundColor: colors.successSoft, borderColor: colors.success },
                          ]}
                        >
                          <Text style={[styles.statusCalloutTitle, { color: colors.success }]}>
                            ✓ Análise concluída
                          </Text>
                          <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                            {visionMeta?.filledCount || 0} campo(s) preenchido(s)
                            {visionMeta?.confidence
                              ? ` • Precisão da leitura: ${Math.round(visionMeta.confidence * 100)}%`
                              : ''}
                          </Text>
                        </View>
                      ) : visionState === 'fallback_offline' || visionState === 'error' ? (
                        <View
                          testID="single-ai-status-warning"
                          style={[
                            styles.statusCallout,
                            { backgroundColor: colors.warningSoft, borderColor: colors.warning },
                          ]}
                        >
                          <Text style={[styles.statusCalloutTitle, { color: colors.warning }]}>
                            ⚠️ IA indisponível no momento
                          </Text>
                          <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                            Sua foto foi salva em alta qualidade. Você pode tentar novamente ou
                            preencher os campos abaixo.
                          </Text>
                        </View>
                      ) : (
                        <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                          Toque na foto para ampliar em tela cheia.
                        </Text>
                      )}

                      <View style={styles.actionRow}>
                        {!analyzingPhoto &&
                        (visionState === 'fallback_offline' ||
                          visionState === 'error' ||
                          visionState === 'success') ? (
                          <TouchableOpacity
                            testID="single-ai-retry-btn"
                            onPress={handleRetrySinglePhotoAnalysis}
                            style={[
                              styles.smallBtnWithIcon,
                              { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                            ]}
                          >
                            <Ionicons name="refresh-outline" size={14} color={colors.primary} />
                            <Text style={[styles.smallBtnText, { color: colors.primary }]}>
                              Tentar IA novamente
                            </Text>
                          </TouchableOpacity>
                        ) : null}

                        <TouchableOpacity
                          testID="single-remove-photo-btn"
                          onPress={handleRemoveSinglePhoto}
                          style={[
                            styles.smallBtnWithIcon,
                            { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
                          ]}
                        >
                          <Ionicons name="trash-outline" size={14} color={colors.danger} />
                          <Text style={[styles.smallBtnText, { color: colors.danger }]}>
                            Remover foto
                          </Text>
                        </TouchableOpacity>
                      </View>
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
                  surfaceBoxStyle,
                ]}
              >
                <View style={styles.stepHeaderRow}>
                  <View style={[styles.stepBadge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.stepBadgeText, { color: colors.primary }]}>2</Text>
                  </View>
                  <View style={styles.flex1}>
                    <Text style={[styles.boxTitle, { color: colors.text }]}>
                      Conferir dados e salvar
                    </Text>
                  </View>
                </View>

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

          {/* MODO 3: IMPORTAÇÃO EM LOTE (FLUXO GUIADO EM 3 PASSOS) */}
          {mode === 'batch' ? (
            <View style={styles.section}>
              <View
                style={[
                  styles.box,
                  surfaceBoxStyle,
                ]}
              >
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Importação em Lote
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Siga os 3 passos abaixo: escolha suas fotos, analise com IA e salve apenas as
                  que quiser na coleção.
                </Text>

                {/* Barra de 3 passos guiados */}
                <View style={styles.stepsStack}>
                  {/* Passo 1 */}
                  <View
                    style={[
                      styles.stepCard,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.stepHeaderRow}>
                      <View style={[styles.stepBadge, { backgroundColor: colors.primarySoft }]}>
                        <Text style={[styles.stepBadgeText, { color: colors.primary }]}>1</Text>
                      </View>
                      <View style={styles.flex1}>
                        <Text style={[styles.stepTitle, { color: colors.text }]}>
                          Selecionar fotos
                        </Text>
                        <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                          {batchProgress.total === 0
                            ? 'Adicione uma ou várias fotos para revisar a fila.'
                            : `${batchProgress.total} foto(s) na fila. Remova as indesejadas antes de analisar.`}
                        </Text>
                      </View>
                      <TouchableOpacity
                        testID="batch-pick-btn"
                        onPress={handlePickBatchPhotos}
                        style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                      >
                        <Ionicons name="albums-outline" size={16} color={colors.primaryText} />
                        <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                          {batchProgress.total === 0 ? 'Selecionar' : '+ Mais'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Passo 2 */}
                  {batchProgress.total > 0 ? (
                    <View
                      style={[
                        styles.stepCard,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: isBatchBusy ? colors.info : colors.border,
                        },
                      ]}
                    >
                      <View style={styles.stepHeaderRow}>
                        <View style={[styles.stepBadge, { backgroundColor: colors.primarySoft }]}>
                          <Text style={[styles.stepBadgeText, { color: colors.primary }]}>2</Text>
                        </View>
                        <View style={styles.flex1}>
                          <Text style={[styles.stepTitle, { color: colors.text }]}>
                            Analisar com IA
                          </Text>
                          <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                            Progresso da fila: {batchProgress.completed} de {batchProgress.total} (
                            {progressPercent}%)
                          </Text>
                        </View>
                        <TouchableOpacity
                          testID="batch-start-btn"
                          disabled={!isBatchBusy && queuedCount === 0}
                          onPress={() => {
                            if (isBatchBusy) {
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
                            styles.primaryBtn,
                            {
                              backgroundColor: isBatchBusy
                                ? colors.warning
                                : queuedCount > 0
                                ? colors.primary
                                : colors.border,
                            },
                          ]}
                        >
                          <Ionicons
                            name={isBatchBusy ? 'pause-outline' : 'sparkles-outline'}
                            size={16}
                            color={
                              isBatchBusy || queuedCount > 0
                                ? colors.primaryText
                                : colors.textMuted
                            }
                          />
                          <Text
                            style={[
                              styles.primaryBtnText,
                              {
                                color:
                                  isBatchBusy || queuedCount > 0
                                    ? colors.primaryText
                                    : colors.textMuted,
                              },
                            ]}
                          >
                            {isBatchBusy
                              ? 'Pausar'
                              : batchProgress.isPaused && queuedCount > 0
                              ? `Retomar (${queuedCount})`
                              : queuedCount > 0
                              ? `Analisar (${queuedCount})`
                              : 'Concluído'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Barra de progresso real da fila */}
                      <View
                        style={[
                          styles.progressTrack,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${progressPercent}%` as any,
                              backgroundColor:
                                progressPercent === 100 ? colors.success : colors.primary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}

                  {/* Passo 3 */}
                  {batchProgress.total > 0 ? (
                    <View
                      style={[
                        styles.stepCard,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <View style={styles.stepHeaderRow}>
                        <View style={[styles.stepBadge, { backgroundColor: colors.primarySoft }]}>
                          <Text style={[styles.stepBadgeText, { color: colors.primary }]}>3</Text>
                        </View>
                        <View style={styles.flex1}>
                          <Text style={[styles.stepTitle, { color: colors.text }]}>
                            Salvar na coleção
                          </Text>
                          <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                            Prontos: {batchProgress.readyForReview} • Selecionados:{' '}
                            {batchProgress.approved} • Duplicatas:{' '}
                            {batchProgress.duplicatesFlagged} • Erros: {batchProgress.errors}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.actionRow}>
                        {batchProgress.readyForReview > 0 ? (
                          <TouchableOpacity
                            testID="batch-approve-all-btn"
                            onPress={() => batchQueue.approveAllNonDuplicates()}
                            style={[
                              styles.secondaryBtn,
                              { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                            ]}
                          >
                            <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
                              Selecionar Prontos ({batchProgress.readyForReview})
                            </Text>
                          </TouchableOpacity>
                        ) : null}

                        <TouchableOpacity
                          testID="batch-save-approved-btn"
                          onPress={handleSaveApprovedBatch}
                          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                        >
                          <Ionicons name="checkmark-done-outline" size={16} color={colors.primaryText} />
                          <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                            Salvar Selecionados ({batchProgress.approved})
                          </Text>
                        </TouchableOpacity>

                        {batchProgress.errors > 0 ? (
                          <TouchableOpacity
                            testID="batch-retry-errors-btn"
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
                              {
                                borderColor: colors.warning,
                                backgroundColor: colors.warningSoft,
                              },
                            ]}
                          >
                            <Text style={[styles.secondaryBtnText, { color: colors.warning }]}>
                              Retentar Erros ({batchProgress.errors})
                            </Text>
                          </TouchableOpacity>
                        ) : null}

                        <TouchableOpacity
                          testID="batch-clear-btn"
                          onPress={() => {
                            setEditingBatchId(null);
                            batchQueue.clearCompletedOrAll(false);
                          }}
                          style={[
                            styles.secondaryBtn,
                            { borderColor: colors.border, backgroundColor: colors.surface },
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
              </View>

              {/* Cards da fila em lote */}
              {batchItems.map((qItem) => {
                const isEditing = editingBatchId === qItem.queueId;
                const statusInfo = getBatchStatusPresentation(qItem.status, colors);
                const extractedTitle = buildItemDisplayTitle(qItem.draftFields, activeTemplate);
                const hasFields = Object.values(qItem.draftFields).some(
                  (v) => v !== undefined && v !== null && v !== ''
                );
                const summaryParts = [
                  qItem.draftFields.marca ? String(qItem.draftFields.marca) : '',
                  qItem.draftFields.sabor ? String(qItem.draftFields.sabor) : '',
                  qItem.draftFields.volumeMl ? `${String(qItem.draftFields.volumeMl)} mL` : '',
                ].filter(Boolean);
                const isOnlineExtraction = Boolean(
                  qItem.extracted && qItem.extracted.providerUsed !== 'offline'
                );
                const precisionText =
                  qItem.status === 'ready_for_review' && hasFields
                    ? isOnlineExtraction && qItem.extracted?.confiancaIa
                      ? ` • Precisão ${Math.round(qItem.extracted.confiancaIa * 100)}%`
                      : ' • Revise os campos'
                    : '';
                const canSelect =
                  qItem.approved ||
                  qItem.status === 'ready_for_review' ||
                  qItem.status === 'duplicate_detected' ||
                  hasFields;

                return (
                  <View
                    key={qItem.queueId}
                    testID={`batch-card-${qItem.queueId}`}
                    style={[
                      styles.batchCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() =>
                        openViewer(
                          [
                            {
                              uri: qItem.mediaAsset?.uri || qItem.sourceUri,
                              label: qItem.fileName || 'Foto do lote',
                            },
                          ],
                          0,
                          extractedTitle || qItem.fileName || 'Foto do lote'
                        )
                      }
                    >
                      <Image
                        source={{
                          uri: qItem.mediaAsset?.thumbnailUri || qItem.sourceUri,
                        }}
                        style={[
                          styles.batchThumbPortrait,
                          { backgroundColor: colors.surfaceElevated },
                        ]}
                        resizeMode="contain"
                      />
                    </TouchableOpacity>

                    <View style={styles.batchBody}>
                      <View style={styles.batchHeaderRow}>
                        <Text
                          style={[styles.batchTitle, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {extractedTitle || qItem.fileName || 'Aguardando análise'}
                        </Text>

                        <TouchableOpacity
                          testID={`batch-remove-${qItem.queueId}`}
                          disabled={qItem.status === 'analyzing' || qItem.status === 'hashing'}
                          onPress={() => {
                            if (editingBatchId === qItem.queueId) {
                              setEditingBatchId(null);
                            }
                            batchQueue.removeItem(qItem.queueId);
                          }}
                          style={[
                            styles.smallBtnWithIcon,
                            { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
                          ]}
                        >
                          <Ionicons name="trash-outline" size={13} color={colors.danger} />
                          <Text style={[styles.smallBtnText, { color: colors.danger }]}>
                            Remover
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.badgeRow}>
                        <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
                          <Text style={[styles.statusBadgeText, { color: statusInfo.color }]}>
                            {statusInfo.label}
                            {precisionText}
                          </Text>
                        </View>
                      </View>

                      {summaryParts.length > 0 ? (
                        <Text
                          style={[styles.metaNote, { color: colors.textSecondary }]}
                          numberOfLines={1}
                        >
                          {summaryParts.join(' • ')}
                        </Text>
                      ) : null}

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
                          testID={`batch-select-${qItem.queueId}`}
                          disabled={!canSelect}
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
                              borderColor: qItem.approved
                                ? colors.primary
                                : colors.border,
                              opacity: canSelect ? 1 : 0.5,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.smallBtnText,
                              { color: qItem.approved ? colors.primary : colors.text },
                            ]}
                          >
                            {qItem.approved ? '✓ Selecionado' : 'Selecionar'}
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

                        {(qItem.status === 'error' || qItem.status === 'ready_for_review') ? (
                          <TouchableOpacity
                            testID={`batch-reanalyze-${qItem.queueId}`}
                            disabled={batchProgress.isRunning}
                            onPress={() =>
                              batchQueue.reanalyzeItem(qItem.queueId, {
                                collectionId: activeCollection.id,
                                template: activeTemplate,
                                config: aiConfig,
                                existingItems: activeItems,
                              })
                            }
                            style={[
                              styles.smallBtnWithIcon,
                              {
                                backgroundColor: colors.surfaceElevated,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <Ionicons name="refresh-outline" size={13} color={colors.text} />
                            <Text style={[styles.smallBtnText, { color: colors.text }]}>
                              Reanalisar
                            </Text>
                          </TouchableOpacity>
                        ) : null}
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
                                      {
                                        color: activeSt ? colors.primary : colors.textSecondary,
                                      },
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
      </KeyboardAvoidingView>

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

      <ImageViewerModal
        visible={viewerState.visible}
        images={viewerState.images}
        initialIndex={viewerState.initialIndex}
        title={viewerState.title}
        onClose={() => setViewerState((prev) => ({ ...prev, visible: false }))}
      />
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  safeTransparent: { flex: 1, backgroundColor: 'transparent' },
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
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  segmentText: { fontSize: 12, fontWeight: '800' },
  section: { gap: 12 },
  box: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  boxTitle: { fontSize: 16, fontWeight: '800' },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: { fontSize: 13, fontWeight: '900' },
  stepTitle: { fontSize: 14, fontWeight: '800' },
  stepsStack: { gap: 8 },
  stepCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  flex1: { flex: 1, minWidth: 0 },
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
    alignItems: 'center',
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
  loadingText: { fontSize: 12, fontWeight: '700', flex: 1 },
  metaNote: { fontSize: 12, lineHeight: 17 },
  statusCallout: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  statusCalloutTitle: { fontSize: 13, fontWeight: '800' },
  previewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  previewThumbPortrait: {
    width: 80,
    height: 106,
    borderRadius: 10,
    borderWidth: 1,
  },
  previewInfo: { flex: 1, gap: 8, minWidth: 0 },
  batchCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    alignItems: 'flex-start',
  },
  batchThumbPortrait: { width: 72, height: 96, borderRadius: 8 },
  batchBody: { flex: 1, gap: 5, minWidth: 0 },
  batchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  batchTitle: { fontSize: 14, fontWeight: '800', flex: 1, minWidth: 0 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallBtnWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  inlineEditBox: {
    marginTop: 6,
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
