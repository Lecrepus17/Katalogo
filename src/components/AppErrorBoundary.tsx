import React from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { offlineRepository } from '../repositories/OfflineCollectionRepository';
import { GoogleDriveSyncService } from '../services/sync/GoogleDriveSyncService';
import { showAppAlert } from '../utils/alert';
import { downloadTextFileOnWeb } from '../utils/desktopPwa';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * ErrorBoundary global para evitar tela branca/crash silencioso no APK e oferecer
 * recuperação imediata ou exportação de backup de emergência dos metadados locais.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado na interface.',
    };
  }

  componentDidCatch(error: Error): void {
    // Log discreto apenas para diagnóstico local
    if (typeof console !== 'undefined' && console.error) {
      console.error('[AppErrorBoundary]', error);
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleEmergencyExport = async (): Promise<void> => {
    try {
      await offlineRepository.initialize();
      const [collections, customTemplates, items, tombstones] = await Promise.all([
        offlineRepository.listCollections(),
        offlineRepository.listCustomTemplates(),
        offlineRepository.listAllItems(),
        offlineRepository.getTombstones(),
      ]);

      const payload = GoogleDriveSyncService.buildBackupPayload({
        collections,
        customTemplates,
        items,
        tombstones,
        deviceLabel: `${Platform.OS}_emergency`,
      });
      const json = JSON.stringify(payload, null, 2);
      const filename = `katalogo_emergencia_${new Date().toISOString().slice(0, 10)}.json`;

      if (Platform.OS === 'web') {
        const ok = downloadTextFileOnWeb(filename, json);
        showAppAlert(
          ok ? 'Backup de emergência salvo!' : 'Erro',
          ok ? `Arquivo ${filename} baixado.` : 'Não foi possível exportar o arquivo.'
        );
        return;
      }

      const base = FileSystem.cacheDirectory || FileSystem.documentDirectory || 'file:///tmp/';
      const target = `${base}${filename}`;
      await FileSystem.writeAsStringAsync(target, json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(target, { mimeType: 'application/json' });
      } else {
        showAppAlert('Backup salvo', `Arquivo salvo em: ${target}`);
      }
    } catch (err) {
      showAppAlert(
        'Erro ao exportar',
        err instanceof Error ? err.message : 'Não foi possível gerar o backup de emergência.'
      );
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.card}>
          <Text style={styles.title}>Algo inesperado aconteceu</Text>
          <Text style={styles.subtitle}>
            Seus dados locais continuam seguros no dispositivo. Tente recarregar ou exporte um
            backup JSON de emergência antes de fechar o app.
          </Text>
          {this.state.errorMessage ? (
            <Text style={styles.detail} numberOfLines={4}>
              {this.state.errorMessage}
            </Text>
          ) : null}

          <TouchableOpacity
            testID="error-boundary-retry-btn"
            onPress={this.handleRetry}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>Tentar Novamente</Text>
          </TouchableOpacity>

          <TouchableOpacity
            testID="error-boundary-export-btn"
            onPress={this.handleEmergencyExport}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryBtnText}>Exportar Backup de Emergência (.json)</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#0B0F17',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#131B29',
    borderColor: '#253249',
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '800',
  },
  subtitle: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 19,
  },
  detail: {
    color: '#FCA5A5',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
  },
  primaryBtn: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#04120B',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
});
