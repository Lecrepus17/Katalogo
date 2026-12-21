import React, { useEffect, useRef, useState } from 'react';
import {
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
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CardAspectRatio,
  CardStylePreset,
  renderItemCardSvg,
} from '../services/cardImage/svgCardRenderer';
import { useTheme } from '../theme';
import { CatalogItem, Collection, CollectionTemplate } from '../types/collection';
import { showAppAlert } from '../utils/alert';
import { captureAndShareCollectorCard } from '../utils/cardExport';
import { copyToClipboard } from '../utils/clipboard';
import { downloadTextFileOnWeb } from '../utils/desktopPwa';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';
import { CollectorShareCard } from './CollectorShareCard';

interface CardShareStudioModalProps {
  visible: boolean;
  onClose: () => void;
  item: CatalogItem;
  collection: Collection;
  template: CollectionTemplate;
  resolvedPhotoUri?: string;
}

const RATIOS: Array<{ id: CardAspectRatio; label: string }> = [
  { id: '1:1', label: '1:1 Quadrado' },
  { id: '4:5', label: '4:5 Feed' },
  { id: '9:16', label: '9:16 Stories' },
];

const STYLES_LIST: Array<{ id: CardStylePreset; label: string }> = [
  { id: 'current', label: 'Tema Atual' },
  { id: 'dark', label: 'Escuro Vitrine' },
  { id: 'light', label: 'Claro Dossiê' },
  { id: 'vibrant', label: 'Neon' },
];

export const CardShareStudioModal: React.FC<CardShareStudioModalProps> = ({
  visible,
  onClose,
  item,
  collection,
  template,
  resolvedPhotoUri,
}) => {
  const { colors } = useTheme();
  const [aspectRatio, setAspectRatio] = useState<CardAspectRatio>('4:5');
  const [stylePreset, setStylePreset] = useState<CardStylePreset>('current');
  const [hidePrivateFields, setHidePrivateFields] = useState(true);
  const [exporting, setExporting] = useState(false);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const handleSharePng = async () => {
    setExporting(true);
    try {
      const res = await captureAndShareCollectorCard(cardRef, item.displayTitle);
      if (!res.ok || Platform.OS === 'web') {
        showAppAlert(res.ok ? 'Card PNG' : 'Atenção', res.message);
      }
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadSvg = () => {
    const svg = renderItemCardSvg({
      item,
      collection,
      template,
      aspectRatio,
      stylePreset,
      palette: {
        background: colors.background,
        surface: colors.surface,
        border: colors.border,
        text: colors.text,
        muted: colors.textMuted,
        accent: collection.accentColor || template.accentColor || colors.primary,
      },
      hidePrivateFields,
      photoDataUri:
        resolvedPhotoUri && resolvedPhotoUri.startsWith('data:image/')
          ? resolvedPhotoUri
          : undefined,
    });
    if (Platform.OS === 'web') {
      const slug = item.displayTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'card';
      const ok = downloadTextFileOnWeb(`${slug}_${aspectRatio.replace(':', 'x')}.svg`, svg, 'image/svg+xml;charset=utf-8');
      showAppAlert(
        ok ? 'SVG baixado!' : 'Erro',
        ok ? 'Card vetorial SVG salvo no computador.' : 'Não foi possível gerar o SVG.'
      );
      return;
    }
    void copyToClipboard(svg, `${item.displayTitle}.svg`);
    showAppAlert('SVG pronto', 'Código SVG copiado/compartilhado!');
  };

  const handleCopyCaption = async () => {
    const lines = [
      `✨ ${item.displayTitle}`,
      `📦 Coleção: ${collection.name}`,
      item.codigoBarras ? `🔖 EAN: ${item.codigoBarras}` : '',
      'Catalogado com Katalogo',
    ].filter(Boolean);
    const ok = await copyToClipboard(lines.join('\n'), item.displayTitle);
    showAppAlert(
      ok ? 'Legenda copiada!' : 'Atenção',
      ok ? 'Cole no Instagram, WhatsApp ou grupo de colecionadores.' : 'Não foi possível copiar.'
    );
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.header,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}
        >
          <View style={styles.headerLeft}>
            <Ionicons name="color-palette-outline" size={20} color={colors.primary} />
            <Text style={[styles.headerTitle, { color: colors.text }]}>Estúdio de Card</Text>
          </View>
          <TouchableOpacity testID="card-studio-close-btn" onPress={onClose}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.inner}>
            <View style={styles.previewWrap}>
              <CollectorShareCard
                ref={cardRef}
                item={item}
                collection={collection}
                template={template}
                resolvedPhotoUri={resolvedPhotoUri}
                aspectRatio={aspectRatio}
                cardStylePreset={stylePreset}
                hidePrivateFields={hidePrivateFields}
              />
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Proporção</Text>
            <View style={styles.chipsWrap}>
              {RATIOS.map((r) => {
                const active = aspectRatio === r.id;
                return (
                  <TouchableOpacity
                    key={r.id}
                    testID={`studio-ratio-${r.id}`}
                    onPress={() => setAspectRatio(r.id)}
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
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Estilo visual</Text>
            <View style={styles.chipsWrap}>
              {STYLES_LIST.map((s) => {
                const active = stylePreset === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    testID={`studio-style-${s.id}`}
                    onPress={() => setStylePreset(s.id)}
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
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View
              style={[
                styles.toggleRow,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.text }]}>
                  Ocultar campos privados
                </Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Esconde valor pago e notas pessoais antes de postar.
                </Text>
              </View>
              <Switch
                testID="studio-hide-private-switch"
                value={hidePrivateFields}
                onValueChange={setHidePrivateFields}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                testID="studio-share-png-btn"
                disabled={exporting}
                onPress={handleSharePng}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="share-social-outline" size={16} color={colors.primaryText} />
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  {exporting ? 'Gerando...' : 'Compartilhar PNG'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="studio-download-svg-btn"
                onPress={handleDownloadSvg}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="code-download-outline" size={16} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Exportar SVG
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="studio-copy-caption-btn"
                onPress={handleCopyCaption}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="copy-outline" size={16} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Copiar Legenda
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex1: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 16, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 32 },
  inner: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 12 },
  previewWrap: { width: '100%', maxWidth: 380, alignSelf: 'center' },
  label: { fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 16 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
});
