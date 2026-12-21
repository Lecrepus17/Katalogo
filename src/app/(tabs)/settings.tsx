import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppManualModal } from '../../components/AppManualModal';
import { CatalogPdfExportModal } from '../../components/CatalogPdfExportModal';
import { LegalDocumentModal } from '../../components/LegalDocumentModal';
import { SupportCenterModal } from '../../components/SupportCenterModal';
import { ThemeAppearanceSelector } from '../../components/ThemeAppearanceSelector';
import { useApp } from '../../context/AppContext';
import { LegalDocType } from '../../data/legalDocs';
import { VisionCatalogService } from '../../services/ai/VisionCatalogService';
import {
  appUpdateService,
  getInstalledAppInfo,
} from '../../services/sync/AppUpdateService';
import { getGoogleRedirectUri } from '../../services/sync/GoogleAuthService';
import { useTheme } from '../../theme';
import { AiProviderId, DEFAULT_AI_PROVIDER_MODELS } from '../../types/ai';
import { showAppAlert } from '../../utils/alert';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../../utils/binary';
import { buildCollectionCsv } from '../../utils/csvExport';
import {
  downloadBinaryFileOnWeb,
  downloadTextFileOnWeb,
  triggerPwaInstallPrompt,
} from '../../utils/desktopPwa';
import { useKeepScreenAwake } from '../../utils/keepAwake';

const PROVIDERS: Array<{ id: AiProviderId; label: string }> = [
  { id: 'gemini', label: 'Gemini Flash' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'groq', label: 'Groq Vision' },
  { id: 'ollama', label: 'Ollama (PC)' },
  { id: 'offline', label: 'Offline' },
];

export default function SettingsScreen() {
  const { colors, tokens } = useTheme();
  const {
    activeCollection,
    activeTemplate,
    activeItems,
    collections,
    allItems,
    aiConfig,
    updateAiConfig,
    googleClientId,
    setGoogleClientId,
    googleClientSecret,
    setGoogleClientSecret,
    googleAuthSession,
    driveAccessToken,
    setDriveAccessToken,
    connectGoogleDriveOAuth,
    refreshGoogleDriveSession,
    disconnectGoogleDrive,
    supabaseConfig,
    updateSupabaseConfig,
    exportBackupJson,
    importBackupJson,
    exportBackupZip,
    importBackupZip,
    syncWithDrive,
    deleteCloudDriveBackup,
    syncStatus,
    lastSyncMessage,
    syncWithSupabase,
    cleanupUnusedMedia,
    backupHealth,
    autoSyncDriveOnOpen,
    setAutoSyncDriveOnOpen,
    updateInfo,
    checkForUpdates,
    openOnboarding,
  } = useApp();

  const [syncingDrive, setSyncingDrive] = useState(false);
  const [deletingCloudBackup, setDeletingCloudBackup] = useState(false);
  const [connectingOAuth, setConnectingOAuth] = useState(false);
  const [refreshingOAuth, setRefreshingOAuth] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);
  const [processingZip, setProcessingZip] = useState(false);
  const [cleaningMedia, setCleaningMedia] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pdfModalVisible, setPdfModalVisible] = useState(false);
  const [manualVisible, setManualVisible] = useState(false);
  const [supportVisible, setSupportVisible] = useState(false);
  const [legalDocOpen, setLegalDocOpen] = useState<LegalDocType | null>(null);

  const installedAppInfo = getInstalledAppInfo();
  useKeepScreenAwake(processingZip || syncingDrive, 'katalogo-backup-sync');

  const isGoogleConnected = Boolean(
    googleAuthSession.accessToken ||
      googleAuthSession.refreshToken ||
      googleAuthSession.brokerSessionHandle
  );
  const hasGoogleConfig = Boolean(googleClientId.trim());

  const handleDeleteCloudBackup = () => {
    showAppAlert(
      'Excluir backup na nuvem?',
      'Isso remove a pasta Katalogo_Backup do seu Google Drive. Seus dados locais neste aparelho permanecem intactos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            setDeletingCloudBackup(true);
            try {
              const res = await deleteCloudDriveBackup();
              showAppAlert(res.ok ? 'Backup removido' : 'Atenção', res.message);
            } finally {
              setDeletingCloudBackup(false);
            }
          },
        },
      ]
    );
  };

  const handleExportJson = async () => {
    const json = await exportBackupJson();
    const filename = `katalogo_backup_${new Date().toISOString().slice(0, 10)}.json`;

    if (Platform.OS === 'web') {
      const ok = downloadTextFileOnWeb(filename, json);
      showAppAlert(
        ok ? 'Backup JSON exportado!' : 'Erro ao exportar',
        ok ? `Arquivo ${filename} baixado no computador.` : 'Não foi possível gerar o download.'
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
  };

  const handleImportJson = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      const uri = picked.assets[0].uri;

      let raw = '';
      if (Platform.OS === 'web') {
        const res = await fetch(uri);
        raw = await res.text();
      } else {
        raw = await FileSystem.readAsStringAsync(uri);
      }

      const summary = await importBackupJson(raw);
      showAppAlert(
        'Backup restaurado!',
        `${summary.itemsCount} itens em ${summary.collectionsCount} coleção(ões) mesclados com sucesso.`
      );
    } catch (err) {
      showAppAlert(
        'Erro ao importar',
        err instanceof Error ? err.message : 'Arquivo JSON inválido.'
      );
    }
  };

  const handleExportZip = async () => {
    setProcessingZip(true);
    try {
      const result = await exportBackupZip();
      const filename = `katalogo_backup_completo_${new Date().toISOString().slice(0, 10)}.zip`;

      if (Platform.OS === 'web') {
        const ok = downloadBinaryFileOnWeb(filename, result.bytes, 'application/zip');
        showAppAlert(
          ok ? 'Backup exportado!' : 'Erro ao exportar backup',
          ok
            ? `${filename} baixado com ${result.itemsCount} itens e ${result.photosIncluded} foto(s).`
            : 'Não foi possível gerar o download do arquivo.'
        );
        return;
      }

      const base = FileSystem.cacheDirectory || FileSystem.documentDirectory || 'file:///tmp/';
      const target = `${base}${filename}`;
      await FileSystem.writeAsStringAsync(target, uint8ArrayToBase64(result.bytes), {
        encoding: FileSystem.EncodingType?.Base64 || 'base64',
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(target, { mimeType: 'application/zip' });
      } else {
        showAppAlert(
          'Backup salvo',
          `Salvo em: ${target} (${result.itemsCount} itens, ${result.photosIncluded} foto(s)).`
        );
      }
    } catch (err) {
      showAppAlert(
        'Erro ao exportar backup',
        err instanceof Error ? err.message : 'Falha ao empacotar backup.'
      );
    } finally {
      setProcessingZip(false);
    }
  };

  const handleImportZip = async () => {
    setProcessingZip(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      const uri = picked.assets[0].uri;

      let zipBytes: Uint8Array;
      if (Platform.OS === 'web') {
        const res = await fetch(uri);
        const ab = await res.arrayBuffer();
        zipBytes = new Uint8Array(ab);
      } else {
        const b64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType?.Base64 || 'base64',
        });
        zipBytes = base64ToUint8Array(b64);
      }

      const summary = await importBackupZip(zipBytes);
      showAppAlert(
        'Backup restaurado!',
        `${summary.itemsCount} itens em ${summary.collectionsCount} coleção(ões) e ${summary.photosRestored} foto(s) restaurada(s).`
      );
    } catch (err) {
      showAppAlert(
        'Erro ao restaurar backup',
        err instanceof Error ? err.message : 'Arquivo ZIP inválido.'
      );
    } finally {
      setProcessingZip(false);
    }
  };

  const handleGoogleOAuthConnect = async () => {
    setConnectingOAuth(true);
    try {
      const res = await connectGoogleDriveOAuth();
      showAppAlert(res.ok ? 'Google Drive Conectado' : 'Atenção', res.message);
    } finally {
      setConnectingOAuth(false);
    }
  };

  const handleGoogleRefreshNow = async () => {
    setRefreshingOAuth(true);
    try {
      const res = await refreshGoogleDriveSession();
      showAppAlert(res.ok ? 'Sessão Renovada' : 'Atenção', res.message);
    } finally {
      setRefreshingOAuth(false);
    }
  };

  const handleDriveSync = async () => {
    setSyncingDrive(true);
    try {
      const res = await syncWithDrive();
      showAppAlert(res.ok ? 'Sincronização concluída' : 'Atenção', res.message);
    } finally {
      setSyncingDrive(false);
    }
  };

  const handleSupabaseSync = async () => {
    setSyncingSupabase(true);
    try {
      const res = await syncWithSupabase();
      showAppAlert(res.ok ? 'Sync Supabase' : 'Atenção', res.message);
    } finally {
      setSyncingSupabase(false);
    }
  };

  const handleTestAiConnection = async () => {
    setTestingAi(true);
    try {
      const res = await VisionCatalogService.testConnection(aiConfig);
      showAppAlert(res.ok ? 'IA Vision OK!' : 'Falha na IA Vision', res.message);
    } finally {
      setTestingAi(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = buildCollectionCsv(activeItems, activeTemplate, activeCollection.name);
      const slug = activeCollection.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const filename = `katalogo_${slug || 'colecao'}_${new Date().toISOString().slice(0, 10)}.csv`;

      if (Platform.OS === 'web') {
        const ok = downloadTextFileOnWeb(filename, csv, 'text/csv;charset=utf-8');
        showAppAlert(
          ok ? 'Planilha CSV exportada!' : 'Erro ao exportar',
          ok
            ? `${filename} baixado com ${activeItems.length} item(ns).`
            : 'Não foi possível gerar o download.'
        );
        return;
      }

      const base = FileSystem.cacheDirectory || FileSystem.documentDirectory || 'file:///tmp/';
      const target = `${base}${filename}`;
      await FileSystem.writeAsStringAsync(target, csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(target, { mimeType: 'text/csv' });
      } else {
        showAppAlert('Planilha salva', `Arquivo salvo em: ${target}`);
      }
    } catch (err) {
      showAppAlert(
        'Erro ao exportar CSV',
        err instanceof Error ? err.message : 'Falha ao gerar planilha.'
      );
    }
  };

  const handleInstallPwa = async () => {
    const res = await triggerPwaInstallPrompt();
    showAppAlert('Desktop PWA', res.message);
  };

  const handleCleanupUnusedMedia = async () => {
    setCleaningMedia(true);
    try {
      const result = await cleanupUnusedMedia();
      if (result.removedFiles === 0) {
        showAppAlert('Tudo limpo!', 'Nenhuma foto não utilizada foi encontrada no dispositivo.');
      } else {
        const freedMb = (result.freedBytes / (1024 * 1024)).toFixed(2);
        showAppAlert(
          'Limpeza concluída!',
          `${result.removedFiles} arquivo(s) removido(s) (${freedMb} MB liberados).`
        );
      }
    } finally {
      setCleaningMedia(false);
    }
  };

  const handleCheckForUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await checkForUpdates(true);
      if (!res) {
        showAppAlert(
          'Verificação de Atualização',
          'Não foi possível verificar atualizações no momento. Verifique sua conexão com a internet.'
        );
        return;
      }

      if (!res.hasUpdate) {
        showAppAlert(
          'Katalogo Atualizado',
          `Você já está utilizando a versão mais recente (v${installedAppInfo.version})!`
        );
        return;
      }

      // No Android/iOS, o pop-up UpdateNotificationModal abre automaticamente pelo AppContext.
      // Na Web, exibe orientação com atalho para a última release publicada.
      if (Platform.OS === 'web') {
        showAppAlert(
          'Nova versão disponível!',
          `Katalogo v${res.latestVersion} foi publicado no GitHub (atual: v${res.currentVersion}).`,
          [
            { text: 'Depois', style: 'cancel' },
            {
              text: 'Abrir Última Release',
              onPress: () => {
                void appUpdateService.openLatestReleasePage(res.downloadUrl);
              },
            },
          ]
        );
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleOpenLatestRelease = async () => {
    await appUpdateService.openLatestReleasePage();
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
        <View style={styles.innerContainer}>
          <Text style={[styles.pageTitle, { color: colors.text }]}>
            Ajustes & Backup
          </Text>

          {/* 1. Aparência */}
          <ThemeAppearanceSelector />

          {/* 2. Google Drive (Sincronização na Nuvem) */}
          <View
            style={[
              styles.box,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: tokens.boxRadius,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Google Drive
            </Text>
            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              Salve suas coleções e fotos na sua conta Google para manter celular e PC
              sincronizados.
            </Text>

            {isGoogleConnected ? (
              <View
                testID="google-session-status-badge"
                style={[
                  styles.statusBanner,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primary,
                  },
                ]}
              >
                <Text style={[styles.label, { color: colors.primary }]}>
                  ✓ Conta Google conectada
                </Text>
                <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                  {googleAuthSession.userEmail
                    ? `Conta: ${googleAuthSession.userEmail}`
                    : 'Sincronização automática ativa'}
                </Text>
              </View>
            ) : !hasGoogleConfig ? (
              <View
                style={[
                  styles.statusBanner,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                  Configure o acesso Google no build ou em Opções Avançadas para ativar a nuvem.
                </Text>
              </View>
            ) : null}

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="google-oauth-connect-btn"
                disabled={connectingOAuth}
                onPress={handleGoogleOAuthConnect}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  {connectingOAuth
                    ? 'Conectando...'
                    : isGoogleConnected
                    ? 'Reconectar Google'
                    : 'Conectar Google Drive'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="drive-sync-btn"
                disabled={syncingDrive}
                onPress={handleDriveSync}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  {syncingDrive ? 'Sincronizando...' : 'Sincronizar Agora'}
                </Text>
              </TouchableOpacity>

              {isGoogleConnected ? (
                <>
                  <TouchableOpacity
                    testID="drive-delete-cloud-btn"
                    disabled={deletingCloudBackup}
                    onPress={handleDeleteCloudBackup}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: colors.warning }]}>
                      {deletingCloudBackup ? 'Removendo...' : 'Excluir Backup Nuvem'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => disconnectGoogleDrive()}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: colors.danger }]}>
                      Desconectar
                    </Text>
                  </TouchableOpacity>
                </>
              ) : null}
            </View>

            {lastSyncMessage ? (
              <Text
                testID="drive-sync-status-text"
                style={[
                  styles.metaNote,
                  {
                    color:
                      syncStatus === 'error'
                        ? colors.danger
                        : syncStatus === 'success'
                        ? colors.success
                        : colors.textSecondary,
                  },
                ]}
              >
                {syncStatus === 'syncing' ? '↻ ' : syncStatus === 'success' ? '✓ ' : ''}
                {lastSyncMessage}
              </Text>
            ) : null}

            <View style={styles.rowBetween}>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.text }]}>
                  Sincronizar ao abrir o app
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Executa sincronização silenciosa automática quando sua conta Google estiver
                  conectada.
                </Text>
              </View>
              <Switch
                testID="auto-sync-drive-switch"
                value={autoSyncDriveOnOpen}
                onValueChange={(v) => setAutoSyncDriveOnOpen(v)}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>
          </View>

          {/* 3. Backup no Dispositivo */}
          <View
            style={[
              styles.box,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: tokens.boxRadius,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Backup no Dispositivo
            </Text>
            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              Exporte um arquivo completo com todas as suas fotos e itens para guardar ou
              transferir entre celular e PC sem depender da internet.
            </Text>

            <View
              testID="backup-health-banner"
              style={[
                styles.statusBanner,
                {
                  backgroundColor:
                    !backupHealth.lastBackupAt ||
                    (backupHealth.daysSinceLastBackup ?? 0) >= 14 ||
                    backupHealth.itemsChangedSinceBackup >= 10
                      ? colors.warningSoft
                      : colors.successSoft,
                  borderColor:
                    !backupHealth.lastBackupAt ||
                    (backupHealth.daysSinceLastBackup ?? 0) >= 14 ||
                    backupHealth.itemsChangedSinceBackup >= 10
                      ? colors.warning
                      : colors.success,
                },
              ]}
            >
              <Text style={[styles.metaNote, { color: colors.text }]}>
                {backupHealth.lastBackupAt
                  ? `Último backup (${backupHealth.lastBackupMethod?.toUpperCase() || 'LOCAL'}): ${
                      backupHealth.daysSinceLastBackup === 0
                        ? 'hoje'
                        : `há ${backupHealth.daysSinceLastBackup} dia(s)`
                    }${
                      backupHealth.itemsChangedSinceBackup > 0
                        ? ` • ${backupHealth.itemsChangedSinceBackup} alteração(ões) desde então`
                        : ' • em dia'
                    }`
                  : 'Nenhum backup realizado ainda neste dispositivo. Recomendado exportar um .zip.'}
              </Text>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="export-zip-btn"
                disabled={processingZip}
                onPress={handleExportZip}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  {processingZip ? 'Gerando backup...' : 'Exportar Backup (.zip)'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="import-zip-btn"
                disabled={processingZip}
                onPress={handleImportZip}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Restaurar Backup (.zip)
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={handleExportJson}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Exportar somente dados (.json)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleImportJson}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Importar dados (.json)
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="export-csv-btn"
                onPress={handleExportCsv}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Exportar Planilha (.csv)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-export-pdf-btn"
                onPress={() => setPdfModalVisible(true)}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Exportar Catálogo (.pdf)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="cleanup-media-btn"
                disabled={cleaningMedia}
                onPress={handleCleanupUnusedMedia}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>
                  {cleaningMedia ? 'Limpando...' : 'Limpar fotos não utilizadas'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* 4. Desktop PWA (apenas Web) */}
          {Platform.OS === 'web' ? (
            <View
              style={[
                styles.box,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: tokens.boxRadius,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <Text style={[styles.boxTitle, { color: colors.text }]}>
                Aplicativo no Computador
              </Text>
              <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                Instale o Katalogo no computador para gerenciar e importar várias fotos com mais
                conforto.
              </Text>
              <TouchableOpacity
                onPress={handleInstallPwa}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  Instalar Katalogo no PC
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* 5. Accordion recolhido por padrão: Opções Avançadas */}
          <View
            style={[
              styles.box,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: tokens.boxRadius,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <TouchableOpacity
              testID="settings-advanced-toggle"
              onPress={() => setAdvancedOpen((prev) => !prev)}
              style={styles.advancedToggleRow}
            >
              <View style={styles.flex1}>
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Opções Avançadas
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Configurações de IA, chaves pessoais e credenciais de sincronização.
                </Text>
              </View>
              <Ionicons
                name={advancedOpen ? 'chevron-up' : 'chevron-down'}
                size={22}
                color={colors.textSecondary}
              />
            </TouchableOpacity>

            {advancedOpen ? (
              <View style={[styles.advancedBody, { borderTopColor: colors.border }]}>
                {/* Motor de IA Vision */}
                <Text style={[styles.subSectionTitle, { color: colors.text }]}>
                  Motor de IA Vision
                </Text>

                <View style={styles.chipsWrap}>
                  {PROVIDERS.map((p) => {
                    const active = aiConfig.provider === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        testID={`ai-provider-${p.id}`}
                        onPress={() =>
                          updateAiConfig({
                            provider: p.id,
                            model: DEFAULT_AI_PROVIDER_MODELS[p.id],
                          })
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceElevated,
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
                          {p.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {aiConfig.provider !== 'offline' ? (
                  <>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      Modelo Vision
                    </Text>
                    <TextInput
                      value={aiConfig.model || ''}
                      onChangeText={(txt) => updateAiConfig({ model: txt })}
                      placeholder={DEFAULT_AI_PROVIDER_MODELS[aiConfig.provider]}
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </>
                ) : null}

                {aiConfig.provider === 'gemini' ||
                aiConfig.provider === 'openrouter' ||
                aiConfig.provider === 'groq' ? (
                  <>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex1}>
                        <Text style={[styles.label, { color: colors.text }]}>
                          Usar serviço de IA padrão do app
                        </Text>
                        <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                          Protege as chaves de IA no servidor com troca automática entre modelos.
                        </Text>
                      </View>
                      <Switch
                        testID="ai-supabase-proxy-switch"
                        value={aiConfig.useSupabaseProxy ?? true}
                        onValueChange={(v) => updateAiConfig({ useSupabaseProxy: v })}
                        trackColor={{ false: colors.border, true: colors.primary }}
                      />
                    </View>

                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      Chave de API Pessoal (opcional)
                    </Text>
                    <TextInput
                      testID="ai-api-key-input"
                      value={aiConfig.apiKey || ''}
                      onChangeText={(txt) => updateAiConfig({ apiKey: txt })}
                      secureTextEntry
                      placeholder="Substitui o serviço padrão quando preenchida"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </>
                ) : null}

                {aiConfig.provider === 'ollama' ? (
                  <>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      URL do Ollama Local (PC)
                    </Text>
                    <TextInput
                      value={aiConfig.ollamaBaseUrl || ''}
                      onChangeText={(txt) => updateAiConfig({ ollamaBaseUrl: txt })}
                      placeholder="http://localhost:11434"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </>
                ) : null}

                <View style={styles.rowBetween}>
                  <View style={styles.flex1}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Fallback Automático Offline
                    </Text>
                    <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                      Mantém o cadastro funcionando mesmo sem internet.
                    </Text>
                  </View>
                  <Switch
                    testID="ai-offline-fallback-switch"
                    value={aiConfig.offlineFallback ?? true}
                    onValueChange={(v) => updateAiConfig({ offlineFallback: v })}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>

                <View style={styles.rowBetween}>
                  <View style={styles.flex1}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Consultar OpenFoodFacts no Scanner
                    </Text>
                    <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                      Busca informações do código de barras online quando não encontrado
                      localmente.
                    </Text>
                  </View>
                  <Switch
                    value={aiConfig.enableOpenFoodFactsFallback}
                    onValueChange={(v) => updateAiConfig({ enableOpenFoodFactsFallback: v })}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>

                <TouchableOpacity
                  testID="ai-test-connection-btn"
                  disabled={testingAi}
                  onPress={handleTestAiConnection}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.primary },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
                    {testingAi ? 'Testando IA Vision...' : 'Testar Conexão IA Vision'}
                  </Text>
                </TouchableOpacity>

                {/* Credenciais Manuais Google OAuth */}
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <Text style={[styles.subSectionTitle, { color: colors.text }]}>
                  Credenciais Manuais Google OAuth
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Redirect URI: {getGoogleRedirectUri()}
                </Text>

                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Google OAuth Client ID
                </Text>
                <TextInput
                  testID="google-client-id-input"
                  value={googleClientId}
                  onChangeText={setGoogleClientId}
                  placeholder="xxxxxxxx.apps.googleusercontent.com"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                {Platform.OS === 'web' ? (
                  <>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      Google Client Secret (opcional no PC/Web)
                    </Text>
                    <TextInput
                      testID="google-client-secret-input"
                      value={googleClientSecret}
                      onChangeText={setGoogleClientSecret}
                      secureTextEntry
                      placeholder="Opcional no PC pessoal"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </>
                ) : null}

                {isGoogleConnected ? (
                  <TouchableOpacity
                    testID="google-oauth-refresh-btn"
                    disabled={refreshingOAuth}
                    onPress={handleGoogleRefreshNow}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                      {refreshingOAuth ? 'Renovando...' : 'Renovar Sessão Google'}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Token OAuth Manual (opcional)
                </Text>
                <TextInput
                  value={driveAccessToken}
                  onChangeText={setDriveAccessToken}
                  secureTextEntry
                  placeholder="Bearer Token Google Drive"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                {/* Sincronização Supabase Customizada */}
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <Text style={[styles.subSectionTitle, { color: colors.text }]}>
                  Sincronização Supabase Customizada
                </Text>

                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  URL do Projeto Supabase
                </Text>
                <TextInput
                  testID="supabase-url-input"
                  value={supabaseConfig.url}
                  onChangeText={(txt) => updateSupabaseConfig({ url: txt })}
                  placeholder="https://seu-projeto.supabase.co"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Chave Pública (Anon Key)
                </Text>
                <TextInput
                  testID="supabase-anon-key-input"
                  value={supabaseConfig.anonKey}
                  onChangeText={(txt) => updateSupabaseConfig({ anonKey: txt })}
                  secureTextEntry
                  placeholder="eyJhbGciOi..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <View style={styles.actionRow}>
                  <View style={styles.halfCol}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      Chave de Sync
                    </Text>
                    <TextInput
                      value={supabaseConfig.syncKey}
                      onChangeText={(txt) => updateSupabaseConfig({ syncKey: txt })}
                      placeholder="default_collector"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.halfCol}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      Bucket de Fotos
                    </Text>
                    <TextInput
                      value={supabaseConfig.bucketName}
                      onChangeText={(txt) => updateSupabaseConfig({ bucketName: txt })}
                      placeholder="katalogo-photos"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </View>
                </View>

                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Dica de segurança: ao usar Supabase em nuvem, substitua &quot;default_collector&quot; por
                  uma chave pessoal única.
                </Text>

                <TouchableOpacity
                  testID="supabase-sync-btn"
                  disabled={syncingSupabase}
                  onPress={handleSupabaseSync}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                    {syncingSupabase ? 'Sincronizando Supabase...' : 'Sincronizar com Supabase'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {/* 6. Sobre o Aplicativo */}
          <View
            style={[
              styles.box,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: tokens.boxRadius,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Sobre o Aplicativo
            </Text>

            <View style={styles.updateInfoRow}>
              <View
                style={[
                  styles.updateLogoWrap,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Image
                  source={require('../../../assets/favicon.png')}
                  style={styles.updateLogo}
                  resizeMode="cover"
                  accessibilityLabel="Logo do Katalogo"
                />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.text, fontSize: 14 }]}>
                  Katalogo
                </Text>
                <Text style={[styles.metaNote, { color: colors.textSecondary }]}>
                  Katalogo v{installedAppInfo.version} (build {installedAppInfo.versionCode})
                </Text>
              </View>
              {updateInfo?.hasUpdate ? (
                <View
                  testID="settings-update-available-pill"
                  style={[
                    styles.updatePill,
                    { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                  ]}
                >
                  <Text style={[styles.updatePillText, { color: colors.primary }]}>
                    Nova v{updateInfo.latestVersion}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              {Platform.OS === 'web'
                ? 'Na Web, novas versões chegam automaticamente pelo servidor. Você também pode abrir a última release publicada no GitHub.'
                : 'O Katalogo verifica automaticamente se há uma nova versão publicada ao abrir o app. Você também pode checar manualmente ou abrir a última release.'}
            </Text>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="check-app-update-btn"
                disabled={checkingUpdate}
                onPress={handleCheckForUpdate}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  {
                    backgroundColor:
                      Platform.OS !== 'web' && updateInfo?.hasUpdate
                        ? colors.primarySoft
                        : colors.surfaceElevated,
                    borderColor:
                      Platform.OS !== 'web' && updateInfo?.hasUpdate
                        ? colors.primary
                        : colors.border,
                  },
                ]}
              >
                {checkingUpdate ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons
                    name={
                      Platform.OS !== 'web' && updateInfo?.hasUpdate
                        ? 'cloud-download-outline'
                        : 'refresh-outline'
                    }
                    size={16}
                    color={
                      Platform.OS !== 'web' && updateInfo?.hasUpdate
                        ? colors.primary
                        : colors.text
                    }
                  />
                )}
                <Text
                  style={[
                    styles.secondaryBtnText,
                    {
                      color:
                        Platform.OS !== 'web' && updateInfo?.hasUpdate
                          ? colors.primary
                          : colors.text,
                    },
                  ]}
                >
                  {checkingUpdate
                    ? 'Verificando...'
                    : Platform.OS !== 'web' && updateInfo?.hasUpdate
                    ? 'Ver Nova Atualização'
                    : 'Verificar Atualizações'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="open-latest-release-btn"
                onPress={handleOpenLatestRelease}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="logo-github" size={16} color={colors.textSecondary} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Abrir Última Release
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="settings-open-manual-btn"
                onPress={() => setManualVisible(true)}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="book-outline" size={16} color={colors.primary} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Manual do Katalogo
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-open-support-btn"
                onPress={() => setSupportVisible(true)}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="help-buoy-outline" size={16} color={colors.primary} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Central de Suporte
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-open-onboarding-btn"
                onPress={openOnboarding}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="compass-outline" size={16} color={colors.textSecondary} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Rever Tour
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="settings-open-privacy-btn"
                onPress={() => setLegalDocOpen('privacy')}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="shield-checkmark-outline" size={16} color={colors.textSecondary} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Privacidade (LGPD)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-open-terms-btn"
                onPress={() => setLegalDocOpen('terms')}
                style={[
                  styles.secondaryBtn,
                  styles.inlineIconBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Termos de Serviço
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <CatalogPdfExportModal
        visible={pdfModalVisible}
        onClose={() => setPdfModalVisible(false)}
        collection={activeCollection}
        template={activeTemplate}
        items={activeItems}
      />

      <AppManualModal visible={manualVisible} onClose={() => setManualVisible(false)} />

      <SupportCenterModal
        visible={supportVisible}
        onClose={() => setSupportVisible(false)}
        supabaseUrl={supabaseConfig.url}
        supabaseAnonKey={supabaseConfig.anonKey}
        diagnostics={{
          appVersion: installedAppInfo.version,
          platform: Platform.OS,
          collectionsCount: collections.length,
          itemsCount: allItems.length,
          activePresetId: activeTemplate.presetId || activeTemplate.id,
          aiProvider: aiConfig.provider,
          timestamp: new Date().toISOString(),
        }}
        onOpenPrivacy={() => {
          setSupportVisible(false);
          setLegalDocOpen('privacy');
        }}
      />

      <LegalDocumentModal
        visible={legalDocOpen !== null}
        docType={legalDocOpen}
        onClose={() => setLegalDocOpen(null)}
        onChangeDocType={setLegalDocOpen}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  innerContainer: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
  pageTitle: { fontSize: 22, fontWeight: '800' },
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  boxTitle: { fontSize: 16, fontWeight: '800' },
  subSectionTitle: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  advancedToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  advancedBody: {
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 4,
    gap: 10,
  },
  divider: {
    height: 1,
    marginVertical: 6,
  },
  statusBanner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  label: { fontSize: 12, fontWeight: '700' },
  metaNote: { fontSize: 12, lineHeight: 17 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  flex1: { flex: 1, gap: 2, minWidth: 0 },
  halfCol: { flex: 1, minWidth: 160, gap: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  inlineIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  updateInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  updateLogoWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  updateLogo: {
    width: '100%',
    height: '100%',
  },
  updatePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  updatePillText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
