import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AtmosphericBackground } from '../../components/AtmosphericBackground';
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import { CardShareStudioModal } from '../../components/CardShareStudioModal';
import { CollectorShareCard } from '../../components/CollectorShareCard';
import { DynamicItemForm } from '../../components/DynamicItemForm';
import { ImageViewerModal } from '../../components/ImageViewerModal';
import { useApp } from '../../context/AppContext';
import { resolveTemplateById } from '../../data/presets/collectionPresets';
import {
  processAndStoreImage,
  resolveMediaDisplayUri,
} from '../../services/media/ImageStorageService';
import { getVisualSurfaceStyle, useTheme } from '../../theme';
import {
  AcquisitionMetadata,
  CustomFieldValue,
  ItemMediaAsset,
  ItemStatus,
} from '../../types/collection';
import { showAppAlert } from '../../utils/alert';
import { captureAndShareCollectorCard } from '../../utils/cardExport';
import { copyToClipboard } from '../../utils/clipboard';
import { encodeItemShareCode } from '../../utils/compactSharing';
import { alertPermissionDenied } from '../../utils/permissions';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeCustomFieldsForTemplate,
} from '../../utils/normalization';

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { colors, isDark, visualStyle } = useTheme();
  const surfaceBoxStyle = getVisualSurfaceStyle(visualStyle, colors, isDark, 'box');
  const {
    allItems,
    collections,
    customTemplates,
    upsertItem,
    deleteItem,
  } = useApp();

  const item = allItems.find((i) => i.id === id);
  const collection =
    collections.find((c) => c.id === item?.collectionId) || collections[0];
  const template = resolveTemplateById(
    item?.templateId || collection?.templateId || 'preset_beverage_cans',
    customTemplates
  );

  const [customFields, setCustomFields] = useState<Record<string, CustomFieldValue>>(
    item?.customFields || {}
  );
  const [status, setStatus] = useState<ItemStatus>(item?.status || 'in_collection');
  const [targetCollectionId, setTargetCollectionId] = useState<string>(
    item?.collectionId || collection?.id || ''
  );
  const [codigoBarras, setCodigoBarras] = useState<string>(item?.codigoBarras || '');
  const [acquisition, setAcquisition] = useState<AcquisitionMetadata>(
    item?.acquisition || {}
  );
  const [media, setMedia] = useState<ItemMediaAsset[]>(item?.media || []);
  const [resolvedPhotoMap, setResolvedPhotoMap] = useState<Record<string, string>>({});
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [cardStudioVisible, setCardStudioVisible] = useState(false);
  const shareCardRef = useRef<React.ComponentRef<typeof View>>(null);
  const bypassUnsavedGuardRef = useRef(false);

  const hasUnsavedChanges = useMemo(() => {
    if (!item) return false;
    if (status !== item.status) return true;
    if (targetCollectionId && targetCollectionId !== item.collectionId) return true;
    if ((codigoBarras.trim() || '') !== (item.codigoBarras?.trim() || '')) return true;
    if (JSON.stringify(customFields) !== JSON.stringify(item.customFields || {})) return true;
    if (JSON.stringify(acquisition) !== JSON.stringify(item.acquisition || {})) return true;
    const currentMediaKey = media.map((m) => `${m.sha256}:${m.isPrimary ? '1' : '0'}`).join('|');
    const savedMediaKey = (item.media || [])
      .map((m) => `${m.sha256}:${m.isPrimary ? '1' : '0'}`)
      .join('|');
    return currentMediaKey !== savedMediaKey;
  }, [item, status, targetCollectionId, codigoBarras, customFields, acquisition, media]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const unsub = (navigation as any)?.addListener?.('beforeRemove', (e: any) => {
      if (bypassUnsavedGuardRef.current) return;
      e?.preventDefault?.();
      showAppAlert(
        'Alterações não salvas',
        'Você modificou este item mas ainda não salvou. Deseja sair e descartar as alterações?',
        [
          { text: 'Continuar editando', style: 'cancel' },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              bypassUnsavedGuardRef.current = true;
              if (e?.data?.action) {
                (navigation as any)?.dispatch?.(e.data.action);
              } else {
                router.back();
              }
            },
          },
        ]
      );
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [navigation, hasUnsavedChanges, router]);

  useEffect(() => {
    if (!hasUnsavedChanges || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (bypassUnsavedGuardRef.current) return false;
      showAppAlert(
        'Alterações não salvas',
        'Você modificou este item mas ainda não salvou. Deseja sair e descartar as alterações?',
        [
          { text: 'Continuar editando', style: 'cancel' },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              bypassUnsavedGuardRef.current = true;
              router.back();
            },
          },
        ]
      );
      return true;
    });
    return () => sub.remove();
  }, [hasUnsavedChanges, router]);

  useEffect(() => {
    if (!item) return;
    setCustomFields(item.customFields);
    setStatus(item.status);
    setTargetCollectionId(item.collectionId);
    setCodigoBarras(item.codigoBarras || '');
    setAcquisition(item.acquisition || {});
    setMedia(item.media || []);
  }, [item]);

  useEffect(() => {
    let active = true;
    (async () => {
      const entries: Record<string, string> = {};
      for (const asset of media) {
        const uri = await resolveMediaDisplayUri(asset, false).catch(() => '');
        if (uri) entries[asset.id] = uri;
      }
      if (active) setResolvedPhotoMap(entries);
    })();
    return () => {
      active = false;
    };
  }, [media]);

  if (!item) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.notFound}>
          <Text style={[styles.notFoundTitle, { color: colors.text }]}>
            Item não encontrado
          </Text>
          <TouchableOpacity
            onPress={() => router.replace('/')}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
              Voltar à Prateleira
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const primaryMedia = media.find((m) => m.isPrimary) || media[0];
  const resolvedPrimaryUri = primaryMedia
    ? resolvedPhotoMap[primaryMedia.id] || primaryMedia.thumbnailUri || primaryMedia.uri
    : undefined;
  const viewerImages = media
    .map((asset, idx) => ({
      uri: resolvedPhotoMap[asset.id] || asset.uri || asset.thumbnailUri || '',
      label: primaryMedia?.id === asset.id ? 'Principal' : `Foto #${idx + 1}`,
    }))
    .filter((entry) => Boolean(entry.uri));
  const primaryViewerIndex = Math.max(
    0,
    media.findIndex((m) => m.id === primaryMedia?.id)
  );

  const handleAddPhoto = async (useCamera: boolean) => {
    try {
      let uri = '';
      let sourceWidth: number | undefined;
      let sourceHeight: number | undefined;
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          alertPermissionDenied({
            title: 'Permissão necessária',
            message: 'Autorize a câmera para fotografar o item.',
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
        sourceWidth = shot.assets[0].width;
        sourceHeight = shot.assets[0].height;
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && Platform.OS !== 'web') {
          alertPermissionDenied({
            title: 'Permissão necessária',
            message: 'Autorize a galeria para adicionar fotos.',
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
        sourceWidth = picked.assets[0].width;
        sourceHeight = picked.assets[0].height;
      }

      setAddingPhoto(true);
      const processed = await processAndStoreImage(uri, {
        isPrimary: media.length === 0,
        sourceWidth,
        sourceHeight,
      });

      if (media.some((m) => m.sha256 === processed.asset.sha256)) {
        showAppAlert('Foto já adicionada', 'Esta foto já está vinculada a este item.');
        return;
      }

      setMedia((prev) =>
        prev.some((m) => m.sha256 === processed.asset.sha256)
          ? prev
          : [...prev, processed.asset]
      );
    } catch (err) {
      showAppAlert(
        'Erro ao adicionar foto',
        err instanceof Error ? err.message : 'Não foi possível processar a imagem.'
      );
    } finally {
      setAddingPhoto(false);
    }
  };

  const handleSetPrimaryPhoto = (assetId: string) => {
    setMedia((prev) => {
      const target = prev.find((m) => m.id === assetId);
      if (!target) return prev;
      const others = prev
        .filter((m) => m.id !== assetId)
        .map((m) => ({ ...m, isPrimary: false }));
      return [{ ...target, isPrimary: true }, ...others];
    });
  };

  const handleRemovePhoto = (assetId: string) => {
    setMedia((prev) => {
      const filtered = prev.filter((m) => m.id !== assetId);
      if (filtered.length > 0 && !filtered.some((m) => m.isPrimary)) {
        filtered[0] = { ...filtered[0], isPrimary: true };
      }
      return filtered;
    });
  };

  const handleSaveChanges = async () => {
    const normalizedFields = normalizeCustomFieldsForTemplate(
      customFields as Record<string, unknown>,
      template
    );
    const updated = {
      ...item,
      collectionId: targetCollectionId || item.collectionId,
      status,
      codigoBarras: codigoBarras.trim() || undefined,
      customFields: normalizedFields,
      acquisition,
      media,
      displayTitle: buildItemDisplayTitle(normalizedFields, template),
      updatedAt: new Date().toISOString(),
    };
    updated.searchTokens = buildItemSearchTokens(updated, template);
    await upsertItem(updated);
    bypassUnsavedGuardRef.current = false;
    showAppAlert('Atualizado!', `"${updated.displayTitle}" foi salvo.`);
  };

  const handleDuplicateItem = async () => {
    const now = new Date().toISOString();
    const normalizedFields = normalizeCustomFieldsForTemplate(
      customFields as Record<string, unknown>,
      template
    );
    const cloned = {
      ...item,
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      collectionId: targetCollectionId || item.collectionId,
      status: item.status === 'in_collection' ? ('duplicate_trade' as ItemStatus) : status,
      codigoBarras: codigoBarras.trim() || undefined,
      customFields: normalizedFields,
      acquisition: { ...acquisition },
      media: media.map((m) => ({ ...m })),
      displayTitle: buildItemDisplayTitle(normalizedFields, template),
      createdAt: now,
      updatedAt: now,
    };
    cloned.searchTokens = buildItemSearchTokens(cloned, template);
    await upsertItem(cloned);
    bypassUnsavedGuardRef.current = true;
    showAppAlert(
      'Item duplicado!',
      `Cópia de "${cloned.displayTitle}" criada como ${
        cloned.status === 'duplicate_trade' ? 'Repetida p/ Troca' : 'novo item'
      }.`
    );
    router.replace({ pathname: '/item/[id]', params: { id: cloned.id } });
  };

  const handleShareCard = async () => {
    setCardStudioVisible(true);
  };

  const handleCopyItemCode = async () => {
    const code = encodeItemShareCode({
      ...item,
      status,
      customFields,
      codigoBarras,
      acquisition,
      media,
    });
    const ok = await copyToClipboard(code, item.displayTitle);
    showAppAlert(
      ok ? 'Código copiado!' : 'Atenção',
      ok
        ? 'Código KATALOGO-ITEM-v1: pronto para colar no WhatsApp ou compartilhar.'
        : 'Não foi possível copiar o código do item.'
    );
  };

  const handleDelete = () => {
    showAppAlert(
      'Excluir item?',
      `Deseja remover "${item.displayTitle}" da coleção?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            bypassUnsavedGuardRef.current = true;
            await deleteItem(item.id);
            router.replace('/');
          },
        },
      ]
    );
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
          <CollectorShareCard
            ref={shareCardRef}
            item={{ ...item, status, customFields, codigoBarras, acquisition, media }}
            collection={collection}
            template={template}
            resolvedPhotoUri={resolvedPrimaryUri}
            onPressPhoto={
              viewerImages.length > 0 ? () => setViewerIndex(primaryViewerIndex) : undefined
            }
          />

          <View style={styles.actionRow}>
            <TouchableOpacity
              onPress={handleShareCard}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                Exportar / Compartilhar Card
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="detail-copy-code-btn"
              onPress={handleCopyItemCode}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <Ionicons name="qr-code-outline" size={16} color={colors.text} />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Código</Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="detail-duplicate-btn"
              onPress={handleDuplicateItem}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <Ionicons name="copy-outline" size={16} color={colors.text} />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Duplicar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleDelete}
              style={[
                styles.dangerBtn,
                { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
              ]}
            >
              <Text style={[styles.dangerBtnText, { color: colors.danger }]}>Excluir</Text>
            </TouchableOpacity>
          </View>

          {/* Gestão de Fotos do Item (Principal + Galeria Frente/Verso/Lote) */}
          <View
            style={[
              styles.box,
              surfaceBoxStyle,
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Fotos do Item ({media.length})
            </Text>
            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              Adicione fotos extras (frente, verso, detalhe do lote), escolha a capa principal ou
              remova imagens. Toque em Salvar Alterações para gravar.
            </Text>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="detail-add-photo-camera"
                disabled={addingPhoto}
                onPress={() => handleAddPhoto(true)}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="camera-outline" size={16} color={colors.primaryText} />
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  Tirar Foto
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="detail-add-photo-gallery"
                disabled={addingPhoto}
                onPress={() => handleAddPhoto(false)}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="images-outline" size={16} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Adicionar da Galeria
                </Text>
              </TouchableOpacity>
            </View>

            {addingPhoto ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={colors.primary} />
                <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                  Salvando foto em alta qualidade...
                </Text>
              </View>
            ) : null}

            {media.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.mediaStrip}
              >
                {media.map((asset, idx) => {
                  const isMain = primaryMedia?.id === asset.id;
                  const thumb = resolvedPhotoMap[asset.id] || asset.thumbnailUri || asset.uri;
                  return (
                    <View
                      key={asset.id}
                      style={[
                        styles.mediaCard,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: isMain ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setViewerIndex(idx)}
                      >
                        <Image
                          source={{ uri: thumb }}
                          style={styles.mediaThumb}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                      <Text style={[styles.mediaBadge, { color: isMain ? colors.primary : colors.textMuted }]}>
                        {isMain ? '★ Principal' : `Foto #${idx + 1}`}
                      </Text>
                      <View style={styles.mediaBtnsRow}>
                        {!isMain ? (
                          <TouchableOpacity
                            testID={`detail-set-primary-${asset.id}`}
                            onPress={() => handleSetPrimaryPhoto(asset.id)}
                            style={[
                              styles.miniBtn,
                              { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                            ]}
                          >
                            <Text style={[styles.miniBtnText, { color: colors.primary }]}>
                              Capa
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          testID={`detail-remove-photo-${asset.id}`}
                          onPress={() => handleRemovePhoto(asset.id)}
                          style={[
                            styles.miniBtn,
                            { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
                          ]}
                        >
                          <Text style={[styles.miniBtnText, { color: colors.danger }]}>
                            Remover
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>

          <View
            style={[
              styles.box,
              surfaceBoxStyle,
            ]}
          >
            {collections.length > 1 ? (
              <View style={styles.collectionPickerBlock}>
                <Text style={[styles.metaNote, { color: colors.textSecondary, fontWeight: '700' }]}>
                  Coleção do Item
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.collectionPickerRow}
                >
                  {collections.map((col) => {
                    const active = targetCollectionId === col.id;
                    return (
                      <TouchableOpacity
                        key={col.id}
                        testID={`detail-move-col-${col.id}`}
                        onPress={() => setTargetCollectionId(col.id)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
                            borderColor: active ? colors.primary : colors.border,
                            paddingVertical: 6,
                            paddingHorizontal: 10,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniBtnText,
                            { color: active ? colors.primary : colors.textSecondary },
                          ]}
                        >
                          {col.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <DynamicItemForm
              template={template}
              customFields={customFields}
              onChangeField={(k, v) => setCustomFields((prev) => ({ ...prev, [k]: v }))}
              status={status}
              onChangeStatus={setStatus}
              codigoBarras={codigoBarras}
              onChangeBarcode={setCodigoBarras}
              acquisition={acquisition}
              onChangeAcquisition={(patch) =>
                setAcquisition((prev) => ({ ...prev, ...patch }))
              }
              onOpenBarcodeScanner={() => setScannerVisible(true)}
            />

            <TouchableOpacity
              testID="detail-save-btn"
              onPress={handleSaveChanges}
              style={[
                styles.saveFullBtn,
                { backgroundColor: hasUnsavedChanges ? colors.warning : colors.primary },
              ]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                {hasUnsavedChanges ? 'Salvar Alterações • Pendente' : 'Salvar Alterações'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <BarcodeScannerModal
        visible={scannerVisible}
        onClose={() => setScannerVisible(false)}
        onBarcodeDetected={(code) => setCodigoBarras(code)}
      />

      <ImageViewerModal
        visible={viewerIndex !== null}
        images={viewerImages}
        initialIndex={viewerIndex ?? 0}
        title={item.displayTitle}
        onClose={() => setViewerIndex(null)}
      />

      <CardShareStudioModal
        visible={cardStudioVisible}
        onClose={() => setCardStudioVisible(false)}
        item={{ ...item, status, customFields, codigoBarras, acquisition, media }}
        collection={collection}
        template={template}
        resolvedPhotoUri={resolvedPrimaryUri}
      />
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  safeTransparent: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { padding: 16, paddingBottom: 32 },
  innerContainer: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 14 },
  notFound: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 },
  notFoundTitle: { fontSize: 18, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  metaNote: { fontSize: 12, lineHeight: 17 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  dangerBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  dangerBtnText: { fontSize: 13, fontWeight: '800' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mediaStrip: { gap: 10, paddingVertical: 4 },
  mediaCard: {
    width: 128,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    gap: 6,
    alignItems: 'center',
  },
  mediaThumb: { width: 96, height: 128, borderRadius: 8 },
  mediaBadge: { fontSize: 11, fontWeight: '800' },
  mediaBtnsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  miniBtn: {
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  miniBtnText: { fontSize: 11, fontWeight: '700' },
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 },
  collectionPickerBlock: { gap: 6 },
  collectionPickerRow: { gap: 6 },
  saveFullBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
});
