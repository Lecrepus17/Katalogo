import React, { useEffect } from 'react';
import {
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getVisualSurfaceStyle, useTheme } from '../theme';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';
import { ThemeAppearanceSelector } from './ThemeAppearanceSelector';

export interface ThemeAppearanceModalProps {
  visible: boolean;
  onClose: () => void;
}

export const ThemeAppearanceModal: React.FC<ThemeAppearanceModalProps> = ({
  visible,
  onClose,
}) => {
  const { colors, isDark, visualStyle } = useTheme();
  const insets = useSafeAreaInsets();

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  const modalSurface = getVisualSurfaceStyle(visualStyle, colors, isDark, 'modal');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View
          testID="theme-appearance-modal"
          style={[
            styles.overlay,
            {
              paddingTop: Math.max(insets.top, 14),
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          <TouchableWithoutFeedback>
            <View style={[styles.container, modalSurface]}>
              <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <View style={styles.headerLeft}>
                  <View
                    style={[
                      styles.iconBadge,
                      {
                        backgroundColor: colors.primarySoft,
                        borderRadius: visualStyle.radii.button,
                      },
                    ]}
                  >
                    <Ionicons name="color-palette" size={19} color={colors.primary} />
                  </View>
                  <View style={styles.titleWrap}>
                    <Text
                      style={[
                        styles.title,
                        { color: colors.text, fontFamily: visualStyle.fonts.display },
                      ]}
                      numberOfLines={1}
                    >
                      Aparência & Estilos
                    </Text>
                    <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
                      Modo, cor do tema e 10 estilos gráficos
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  testID="theme-appearance-modal-close"
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar seletor de aparência"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={[
                    styles.closeBtn,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderRadius: visualStyle.radii.button,
                    },
                  ]}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollBody}
              >
                <ThemeAppearanceSelector embedded />
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  container: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  iconBadge: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingBottom: 8,
  },
});
