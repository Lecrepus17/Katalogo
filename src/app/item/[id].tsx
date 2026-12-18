import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import { CollectorShareCard } from '../../components/CollectorShareCard';
import { DynamicItemForm } from '../../components/DynamicItemForm';
import { useApp } from '../../context/AppContext';
import { resolveTemplateById } from '../../data/presets/collectionPresets';
import {
  processAndStoreImage,
  resolveMediaDisplayUri,
} from '../../services/media/ImageStorageService';
import { useTheme } from '../../theme';
import {
  AcquisitionMetadata,
  CustomFieldValue,
  ItemMediaAsset,
  ItemStatus,
} from '../../types/collection';
import { showAppAlert } from '../../utils/alert';
import { captureAndShareCollectorCard } from '../../utils/cardExport';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeCustomFieldsForTemplate,
} from '../../utils/normalization';

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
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
  const [codigoBarras, setCodigoBarras] = useState<string>(item?.codigoBarras || '');
  const [acquisition, setAcquisition] = useState<AcquisitionMetadata>(
    item?.acquisition || {}
  );
  const [media, setMedia] = useState<ItemMediaAsset[]>(item?.media || []);
  const [resolvedPhotoMap, setResolvedPhotoMap] = useState<Record<string, string>>({});
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const shareCardRef = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (!item) return;
    setCustomFields(item.customFields);
    setStatus(item.status);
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

  const handleAddPhoto = async (useCamera: boolean) => {
    try {
      let uri = '';
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showAppAlert('Permissão necessária', 'Autorize a câmera para fotografar o item.');
          return;
        }
        const shot = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.9,
        });
        if (shot.canceled || !shot.assets?.[0]?.uri) return;
        uri = shot.assets[0].uri;
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && Platform.OS !== 'web') {
          showAppAlert('Permissão necessária', 'Autorize a galeria para adicionar fotos.');
          return;
        }
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.9,
        });
        if (picked.canceled || !picked.assets?.[0]?.uri) return;
        uri = picked.assets[0].uri;
      }

      setAddingPhoto(true);
      const processed = await processAndStoreImage(uri, {
        isPrimary: media.length === 0,
      });

      setMedia((prev) => {
        if (prev.some((m) => m.sha256 === processed.asset.sha256)) {
          showAppAlert('Foto já adicionada', 'Esta foto já está vinculada a este item.');
          return prev;
        }
        return [...prev, processed.asset];
      });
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
    showAppAlert('Atualizado!', `"${updated.displayTitle}" foi salvo.`);
  };

  const handleShareCard = async () => {
    const res = await captureAndShareCollectorCard(shareCardRef, item.displayTitle);
    if (!res.ok) {
      showAppAlert('Exportação', res.message);
    }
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
            await deleteItem(item.id);
            router.replace('/');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.innerContainer}>
          <CollectorShareCard
            ref={shareCardRef}
            item={{ ...item, status, customFields, codigoBarras, acquisition, media }}
            collection={collection}
            template={template}
            resolvedPhotoUri={resolvedPrimaryUri}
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
              { backgroundColor: colors.surface, borderColor: colors.border },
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
                  Processando thumbnail e hash SHA-256...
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
                      <Image source={{ uri: thumb }} style={styles.mediaThumb} />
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
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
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
              style={[styles.saveFullBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                Salvar Alterações
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <BarcodeScannerModal
        visible={scannerVisible}
        onClose={() => setScannerVisible(false)}
        onBarcodeDetected={(code) => setCodigoBarras(code)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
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
  mediaThumb: { width: 110, height: 110, borderRadius: 8 },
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
  saveFullBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
});
