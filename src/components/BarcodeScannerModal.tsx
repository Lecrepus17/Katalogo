import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { triggerHapticImpact } from '../utils/haptics';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

interface BarcodeScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onBarcodeDetected: (barcode: string) => void;
}

export function BarcodeScannerModal({
  visible,
  onClose,
  onBarcodeDetected,
}: BarcodeScannerModalProps) {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [scannedOnce, setScannedOnce] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (!visible) {
      setScannedOnce(false);
      setManualCode('');
      setTorchEnabled(false);
      return;
    }
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const handleConfirmManual = () => {
    const clean = manualCode.trim();
    if (!clean) return;
    onBarcodeDetected(clean);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>Leitor de Código de Barras</Text>
          <View style={styles.headerActions}>
            {permission?.granted ? (
              <TouchableOpacity
                testID="scanner-torch-btn"
                onPress={() => setTorchEnabled((prev) => !prev)}
                accessibilityLabel={torchEnabled ? 'Desligar lanterna' : 'Ligar lanterna'}
                style={[
                  styles.torchBtn,
                  {
                    backgroundColor: torchEnabled ? colors.primarySoft : colors.surface,
                    borderColor: torchEnabled ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={torchEnabled ? 'flash' : 'flash-outline'}
                  size={20}
                  color={torchEnabled ? colors.primary : colors.text}
                />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.cameraArea}>
          {permission?.granted ? (
            <View style={styles.cameraWrap}>
              <CameraView
                style={styles.camera}
                facing="back"
                enableTorch={torchEnabled}
                barcodeScannerSettings={{
                  barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'qr'],
                }}
                onBarcodeScanned={
                  scannedOnce
                    ? undefined
                    : (result) => {
                      if (!result?.data) return;
                      setScannedOnce(true);
                      triggerHapticImpact('medium');
                      onBarcodeDetected(result.data);
                      onClose();
                      }
                }
              />
              <View pointerEvents="none" style={styles.viewfinderOverlay}>
                <View style={[styles.viewfinderFrame, { borderColor: colors.primary }]} />
                <Text style={styles.viewfinderHint}>
                  Centralize o código de barras na moldura
                </Text>
              </View>
            </View>
          ) : (
            <View style={[styles.permissionBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="barcode-outline" size={44} color={colors.primary} />
              <Text style={[styles.permTitle, { color: colors.text }]}>
                Permita acesso à câmera para escanear EAN/UPC
              </Text>
              {permission && permission.canAskAgain === false && Platform.OS !== 'web' ? (
                <TouchableOpacity
                  testID="scanner-open-settings-btn"
                  onPress={() => {
                    Linking.openSettings().catch(() => {});
                  }}
                  style={[styles.permBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.permBtnText, { color: colors.primaryText }]}>
                    Abrir Configurações
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => requestPermission()}
                  style={[styles.permBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.permBtnText, { color: colors.primaryText }]}>
                    Ativar Câmera
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        <View style={[styles.manualBox, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <Text style={[styles.manualLabel, { color: colors.textSecondary }]}>
            Ou digite o código manualmente (funciona no PC e Offline):
          </Text>
          <View style={styles.manualRow}>
            <TextInput
              value={manualCode}
              onChangeText={setManualCode}
              placeholder="Ex: 7894900011517"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleConfirmManual}
              style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.confirmBtnText, { color: colors.primaryText }]}>Consultar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  torchBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    padding: 4,
  },
  cameraArea: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
  },
  cameraWrap: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  viewfinderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  viewfinderFrame: {
    width: '78%',
    height: 150,
    borderWidth: 2,
    borderRadius: 14,
    backgroundColor: 'transparent',
  },
  viewfinderHint: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  permissionBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  permTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  permBtn: {
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  permBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  manualBox: {
    padding: 16,
    borderTopWidth: 1,
    gap: 8,
  },
  manualLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  manualRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  confirmBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
