import React, { useEffect, useState } from 'react';
import {
  BackHandler,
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

  useEffect(() => {
    if (!visible) {
      setScannedOnce(false);
      setManualCode('');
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
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.cameraArea}>
          {permission?.granted ? (
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'qr'],
              }}
              onBarcodeScanned={
                scannedOnce
                  ? undefined
                  : (result) => {
                      if (!result?.data) return;
                      setScannedOnce(true);
                      onBarcodeDetected(result.data);
                      onClose();
                    }
              }
            />
          ) : (
            <View style={[styles.permissionBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="barcode-outline" size={44} color={colors.primary} />
              <Text style={[styles.permTitle, { color: colors.text }]}>
                Permita acesso à câmera para escanear EAN/UPC
              </Text>
              <TouchableOpacity
                onPress={() => requestPermission()}
                style={[styles.permBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.permBtnText, { color: colors.primaryText }]}>
                  Ativar Câmera
                </Text>
              </TouchableOpacity>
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
  closeBtn: {
    padding: 4,
  },
  cameraArea: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
  },
  camera: {
    flex: 1,
    borderRadius: 16,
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
