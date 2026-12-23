import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { CatalogItem, Collection, CollectionTemplate, ItemStatus } from '../types/collection';
import { showAppAlert } from '../utils/alert';
import { exportCatalogPdf, prepareCatalogPdfPhotoMap } from '../utils/catalogPdfPrinter';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

interface CatalogPdfExportModalProps {
  visible: boolean;
  onClose: () => void;
  collection: Collection;
  template: CollectionTemplate;
  items: CatalogItem[];
}

const FILTERS: Array<{ id: ItemStatus | 'all'; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'in_collection', label: 'Na Coleção' },
  { id: 'wishlist', label: 'Checklist Wishlist' },
  { id: 'duplicate_trade', label: 'Repetidas p/ Troca' },
];

export const CatalogPdfExportModal: React.FC<CatalogPdfExportModalProps> = ({
  visible,
  onClose,
  collection,
  template,
  items,
}) => {
  const { colors } = useTheme();
  const [filterStatus, setFilterStatus] = useState<ItemStatus | 'all'>('all');
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeAcquisition, setIncludeAcquisition] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [photoProgress, setPhotoProgress] = useState<{ done: number; total: number } | null>(null);

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (Platform.OS === 'web' || Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const count = useMemo(
    () =>
      filterStatus === 'all'
        ? items.length
        : items.filter((i) => i.status === filterStatus).length,
    [items, filterStatus]
  );

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      let photoDataUriMap: Record<string, string> = {};
      if (includePhotos) {
        const subset =
          filterStatus === 'all' ? items : items.filter((i) => i.status === filterStatus);
        photoDataUriMap = await prepareCatalogPdfPhotoMap(subset, {
          onProgress: (done, total) => setPhotoProgress({ done, total }),
        });
        setPhotoProgress(null);
      }

      const res = await exportCatalogPdf({
        collection,
        template,
        items,
        filterStatus,
        includePhotos,
        includeAcquisitionDetails: includeAcquisition,
        photoDataUriMap,
      });
      showAppAlert(res.ok ? 'Catálogo PDF' : 'Atenção', res.message);
      if (res.ok) onClose();
    } finally {
      setPhotoProgress(null);
      setGenerating(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          testID="catalog-pdf-modal"
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Ionicons name="document-text-outline" size={20} color={colors.primary} />
              <Text style={[styles.title, { color: colors.text }]}>Exportar Catálogo (PDF)</Text>
            </View>
            <TouchableOpacity testID="catalog-pdf-close-btn" onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              O que incluir no PDF? ({count} {count === 1 ? 'item' : 'itens'})
            </Text>
            <View style={styles.chipsWrap}>
              {FILTERS.map((f) => {
                const active = filterStatus === f.id;
                return (
                  <TouchableOpacity
                    key={f.id}
                    testID={`pdf-filter-${f.id}`}
                    onPress={() => setFilterStatus(f.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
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
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.rowBetween}>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.text }]}>Incluir fotos nos cards</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Desative para um checklist mais compacto e rápido de imprimir.
                </Text>
              </View>
              <Switch
                value={includePhotos}
                onValueChange={setIncludePhotos}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>

            <View style={styles.rowBetween}>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.text }]}>
                  Incluir preço pago, local e nota
                </Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Recomendado desligar se for compartilhar com terceiros.
                </Text>
              </View>
              <Switch
                value={includeAcquisition}
                onValueChange={setIncludeAcquisition}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>

            <TouchableOpacity
              testID="pdf-generate-btn"
              disabled={generating || count === 0}
              onPress={handleGenerate}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: generating || count === 0 ? 0.6 : 1,
                },
              ]}
            >
              {generating ? (
                <ActivityIndicator size="small" color={colors.primaryText} />
              ) : (
                <Ionicons name="print-outline" size={18} color={colors.primaryText} />
              )}
              <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                {generating
                  ? photoProgress && photoProgress.total > 0
                    ? `Preparando fotos (${photoProgress.done}/${photoProgress.total})...`
                    : 'Gerando PDF...'
                  : 'Gerar Catálogo A4 (PDF)'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '800' },
  body: { gap: 14 },
  label: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 16 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  flex1: { flex: 1, gap: 2 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
});
