import React, { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_MANUAL_SECTIONS } from '../data/manualData';
import { useTheme } from '../theme';
import { stripAccentsAndNormalize } from '../utils/normalization';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

interface AppManualModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AppManualModal: React.FC<AppManualModalProps> = ({ visible, onClose }) => {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const filtered = useMemo(() => {
    const norm = stripAccentsAndNormalize(query);
    if (!norm) return APP_MANUAL_SECTIONS;
    return APP_MANUAL_SECTIONS.filter((sec) => {
      const hay = stripAccentsAndNormalize(
        `${sec.title} ${sec.summary} ${sec.bullets.join(' ')}`
      );
      return hay.includes(norm);
    });
  }, [query]);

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
            <Ionicons name="book-outline" size={20} color={colors.primary} />
            <Text style={[styles.headerTitle, { color: colors.text }]}>Manual do Katalogo</Text>
          </View>
          <TouchableOpacity
            testID="manual-modal-close-btn"
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityLabel="Fechar manual"
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.inner}>
            <View
              style={[
                styles.searchBar,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search-outline" size={18} color={colors.textMuted} />
              <TextInput
                testID="manual-search-input"
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar no manual (ex.: PDF, voz, Ctrl+K)..."
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>

            {filtered.map((sec) => (
              <View
                key={sec.id}
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.sectionTop}>
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                    ]}
                  >
                    <Ionicons name={sec.icon as any} size={18} color={colors.primary} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>{sec.title}</Text>
                    <Text style={[styles.sectionSummary, { color: colors.textSecondary }]}>
                      {sec.summary}
                    </Text>
                  </View>
                </View>

                <View style={styles.bulletList}>
                  {sec.bullets.map((b, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <Text style={[styles.bulletDot, { color: colors.primary }]}>•</Text>
                      <Text style={[styles.bulletText, { color: colors.textSecondary }]}>{b}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}

            {filtered.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Nenhum tópico encontrado para &quot;{query}&quot;.
              </Text>
            ) : null}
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
  closeBtn: { padding: 6 },
  content: { padding: 16, paddingBottom: 32 },
  inner: { width: '100%', maxWidth: 740, alignSelf: 'center', gap: 12 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 4 },
  sectionCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  sectionTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  sectionSummary: { fontSize: 12, marginTop: 2 },
  bulletList: { gap: 6 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bulletDot: { fontSize: 14, lineHeight: 19, fontWeight: '900' },
  bulletText: { flex: 1, fontSize: 13, lineHeight: 19 },
  emptyText: { textAlign: 'center', fontSize: 13, paddingVertical: 24 },
});
