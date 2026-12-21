import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { useApp } from '../context/AppContext';
import { useTheme } from '../theme';
import { QuickSearchResultItem, searchGlobalQuickItems } from '../utils/quickSearch';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

export interface QuickSearchModalProps {
  visible: boolean;
  onClose: () => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({ visible, onClose }) => {
  const router = useRouter();
  const { colors } = useTheme();
  const { collections, allItems, setActiveCollection } = useApp();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (visible) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [visible]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const results = useMemo(
    () =>
      searchGlobalQuickItems({
        query,
        collections,
        items: allItems,
      }),
    [query, collections, allItems]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleSelectItem = async (entry: QuickSearchResultItem) => {
    onClose();
    if (entry.kind === 'collection') {
      await setActiveCollection(entry.collectionId);
      router.push('/(tabs)');
      return;
    }
    if (entry.itemId) {
      router.push(`/item/${entry.itemId}`);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity
          activeOpacity={1}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          testID="quick-search-modal"
          style={[
            styles.dialog,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.searchRow, { borderBottomColor: colors.border }]}>
            <Ionicons name="search" size={18} color={colors.primary} />
            <TextInput
              ref={inputRef}
              testID="quick-search-input"
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar em todas as coleções... (Ctrl+K)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text }]}
              onKeyPress={(e) => {
                const key = e.nativeEvent?.key;
                if (key === 'ArrowDown') {
                  setSelectedIndex((prev) =>
                    Math.min(Math.max(0, results.length - 1), prev + 1)
                  );
                } else if (key === 'ArrowUp') {
                  setSelectedIndex((prev) => Math.max(0, prev - 1));
                } else if (key === 'Enter' && results[selectedIndex]) {
                  void handleSelectItem(results[selectedIndex]);
                }
              }}
            />
            <TouchableOpacity
              testID="quick-search-close-btn"
              onPress={onClose}
              style={styles.escBadge}
            >
              <Text style={[styles.escText, { color: colors.textMuted }]}>ESC</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {results.map((entry, idx) => {
              const active = idx === selectedIndex;
              return (
                <TouchableOpacity
                  key={entry.id}
                  testID={`quick-search-result-${idx}`}
                  onPress={() => void handleSelectItem(entry)}
                  style={[
                    styles.resultRow,
                    {
                      backgroundColor: active ? colors.primarySoft : 'transparent',
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={entry.kind === 'collection' ? 'albums-outline' : 'pricetag-outline'}
                    size={18}
                    color={active ? colors.primary : colors.textSecondary}
                  />
                  <View style={styles.flex1}>
                    <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={1}>
                      {entry.title}
                    </Text>
                    <Text style={[styles.resultSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {entry.subtitle}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}

            {results.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textMuted }]}>
                Nenhum resultado encontrado para &quot;{query}&quot;.
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: Platform.OS === 'web' ? 72 : 48,
    paddingHorizontal: 14,
  },
  dialog: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '72%',
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  input: { flex: 1, fontSize: 15 },
  escBadge: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  escText: { fontSize: 11, fontWeight: '800' },
  list: { maxHeight: 380 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 0.5,
  },
  flex1: { flex: 1, minWidth: 0 },
  resultTitle: { fontSize: 14, fontWeight: '700' },
  resultSub: { fontSize: 12 },
  empty: { padding: 24, textAlign: 'center', fontSize: 13 },
});
