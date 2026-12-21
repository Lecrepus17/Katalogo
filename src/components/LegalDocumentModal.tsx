import React, { useEffect } from 'react';
import { BackHandler, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LegalDocType } from '../data/legalDocs';
import { useTheme } from '../theme';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';
import { LegalDocumentView } from './LegalDocumentView';

interface LegalDocumentModalProps {
  visible: boolean;
  docType: LegalDocType | null;
  onClose: () => void;
  onChangeDocType?: (next: LegalDocType) => void;
}

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  visible,
  docType,
  onClose,
  onChangeDocType,
}) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (Platform.OS === 'web' || Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible || !docType) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={[
          styles.overlay,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        <View
          style={[
            styles.container,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          testID="legal-document-modal"
        >
          <View
            style={[
              styles.header,
              { backgroundColor: colors.surfaceElevated, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.headerLeft}>
              <Ionicons
                name={docType === 'privacy' ? 'shield-checkmark' : 'document-text'}
                size={18}
                color={colors.primary}
              />
              <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                {docType === 'privacy' ? 'Política de Privacidade (LGPD)' : 'Termos de Serviço'}
              </Text>
            </View>
            <TouchableOpacity
              testID="legal-modal-close-btn"
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Fechar documento legal"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <LegalDocumentView docType={docType} onSwitchDoc={onChangeDocType} />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  container: {
    width: '100%',
    maxWidth: 720,
    height: '90%',
    maxHeight: 820,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    paddingRight: 8,
  },
  headerTitle: { fontSize: 15, fontWeight: '800' },
  closeBtn: { padding: 6, borderRadius: 8 },
});
