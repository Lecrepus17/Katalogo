import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CollectorShareCard } from '../../components/CollectorShareCard';
import { DynamicItemForm } from '../../components/DynamicItemForm';
import { useApp } from '../../context/AppContext';
import { resolveTemplateById } from '../../data/presets/collectionPresets';
import { resolveMediaDisplayUri } from '../../services/media/ImageStorageService';
import { useTheme } from '../../theme';
import {
  AcquisitionMetadata,
  CustomFieldValue,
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
  const [resolvedPhotoUri, setResolvedPhotoUri] = useState<string | undefined>(undefined);
  const shareCardRef = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (!item) return;
    setCustomFields(item.customFields);
    setStatus(item.status);
    setCodigoBarras(item.codigoBarras || '');
    setAcquisition(item.acquisition || {});
    const primary = item.media[0];
    if (primary) {
      resolveMediaDisplayUri(primary, false)
        .then((u) => setResolvedPhotoUri(u))
        .catch(() => {});
    }
  }, [item]);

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
            item={{ ...item, status, customFields, codigoBarras, acquisition }}
            collection={collection}
            template={template}
            resolvedPhotoUri={resolvedPhotoUri}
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
            />

            <TouchableOpacity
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  innerContainer: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 14 },
  notFound: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 },
  notFoundTitle: { fontSize: 18, fontWeight: '800' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  dangerBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  dangerBtnText: { fontSize: 13, fontWeight: '800' },
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 },
  saveFullBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
});
