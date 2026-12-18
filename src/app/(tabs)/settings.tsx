import React, { useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../context/AppContext';
import { getGoogleRedirectUri } from '../../services/sync/GoogleAuthService';
import { useTheme } from '../../theme';
import { AiProviderId, DEFAULT_AI_PROVIDER_MODELS } from '../../types/ai';
import { showAppAlert } from '../../utils/alert';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../../utils/binary';
import {
  downloadBinaryFileOnWeb,
  downloadTextFileOnWeb,
  triggerPwaInstallPrompt,
} from '../../utils/desktopPwa';

const PROVIDERS: Array<{ id: AiProviderId; label: string }> = [
  { id: 'gemini', label: 'Gemini Flash' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'groq', label: 'Groq Vision' },
  { id: 'ollama', label: 'Ollama (PC)' },
  { id: 'offline', label: 'Offline' },
];

export default function SettingsScreen() {
  const { colors, isDark, toggleThemeMode } = useTheme();
  const {
    aiConfig,
    updateAiConfig,
    googleClientId,
    setGoogleClientId,
    driveAccessToken,
    setDriveAccessToken,
    connectGoogleDriveOAuth,
    supabaseConfig,
    updateSupabaseConfig,
    exportBackupJson,
    importBackupJson,
    exportBackupZip,
    importBackupZip,
    syncWithDrive,
    syncWithSupabase,
  } = useApp();

  const [syncingDrive, setSyncingDrive] = useState(false);
  const [connectingOAuth, setConnectingOAuth] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);
  const [processingZip, setProcessingZip] = useState(false);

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
        'Backup mesclado!',
        `${summary.itemsCount} itens em ${summary.collectionsCount} coleção(ões) (${summary.conflictsResolved} conflito(s) resolvido(s) pelo SmartMergeEngine).`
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
          ok ? 'Backup ZIP exportado!' : 'Erro ao exportar ZIP',
          ok
            ? `${filename} baixado com ${result.itemsCount} itens e ${result.photosIncluded} foto(s).`
            : 'Não foi possível gerar o download do arquivo ZIP.'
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
          'Backup ZIP salvo',
          `Salvo em: ${target} (${result.itemsCount} itens, ${result.photosIncluded} foto(s)).`
        );
      }
    } catch (err) {
      showAppAlert(
        'Erro ao gerar ZIP',
        err instanceof Error ? err.message : 'Falha ao empacotar backup ZIP.'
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
        'Backup ZIP restaurado!',
        `${summary.itemsCount} itens em ${summary.collectionsCount} coleção(ões), ${summary.photosRestored} foto(s) restaurada(s) (${summary.conflictsResolved} conflito(s) resolvido(s)).`
      );
    } catch (err) {
      showAppAlert(
        'Erro ao importar ZIP',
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
      showAppAlert(res.ok ? 'Google Drive Conectado' : 'Atenção OAuth', res.message);
    } finally {
      setConnectingOAuth(false);
    }
  };

  const handleDriveSync = async () => {
    setSyncingDrive(true);
    try {
      const res = await syncWithDrive();
      showAppAlert(res.ok ? 'Sync Google Drive' : 'Atenção', res.message);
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

  const handleInstallPwa = async () => {
    const res = await triggerPwaInstallPrompt();
    showAppAlert('Desktop PWA', res.message);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.innerContainer}>
          <Text style={[styles.pageTitle, { color: colors.text }]}>
            Configurações, IA & Backup
          </Text>

          {/* Tema */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.flex1}>
                <Text style={[styles.boxTitle, { color: colors.text }]}>
                  Modo Claro Mercado / Escuro Vitrine
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Atual: {isDark ? 'Escuro Vitrine' : 'Claro Mercado'}
                </Text>
              </View>
              <Switch
                value={!isDark}
                onValueChange={() => toggleThemeMode()}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>
          </View>

          {/* Provedor de IA Vision */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Motor de IA Vision Multimodal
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
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {aiConfig.provider !== 'offline' ? (
              <>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Modelo Vision</Text>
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
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Chave de API (armazenada com segurança no dispositivo)
                </Text>
                <TextInput
                  testID="ai-api-key-input"
                  value={aiConfig.apiKey || ''}
                  onChangeText={(txt) => updateAiConfig({ apiKey: txt })}
                  secureTextEntry
                  placeholder="Cole sua API Key"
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
                  Fallback OpenFoodFacts no Scanner
                </Text>
                <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                  Consulta EAN online caso a lata ainda não esteja no acervo offline.
                </Text>
              </View>
              <Switch
                value={aiConfig.enableOpenFoodFactsFallback}
                onValueChange={(v) => updateAiConfig({ enableOpenFoodFactsFallback: v })}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>
          </View>

          {/* Backup Offline (.zip completo com fotos + .json leve) */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Backup Offline (.zip com Fotos & .json)
            </Text>
            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              O backup .zip empacota metadados e todas as fotos SHA-256 para migrar entre celular e
              PC sem internet. A importação mescla via SmartMergeEngine sem perder itens locais.
            </Text>

            <View style={styles.actionRow}>
              <TouchableOpacity
                testID="export-zip-btn"
                disabled={processingZip}
                onPress={handleExportZip}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  {processingZip ? 'Empacotando...' : 'Exportar Backup .zip (com Fotos)'}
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
                  Importar & Restaurar .zip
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
                  Exportar somente .json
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
                  Importar & Mesclar .json
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Google Drive OAuth ao vivo + Sync de Fotos */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Google Drive OAuth & Sync Incremental de Fotos
            </Text>
            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              Redirect URI OAuth: {getGoogleRedirectUri()}
            </Text>

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Google OAuth Client ID (ou EXPO_PUBLIC_GOOGLE_CLIENT_ID)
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
                    : driveAccessToken
                    ? 'Reconectar Google (OAuth)'
                    : 'Conectar com Google (OAuth)'}
                </Text>
              </TouchableOpacity>

              {driveAccessToken ? (
                <TouchableOpacity
                  onPress={() => setDriveAccessToken('')}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.danger }]}>
                    Desconectar
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Token OAuth Ativo (preenchido pelo login acima ou colado manualmente)
            </Text>
            <TextInput
              value={driveAccessToken}
              onChangeText={setDriveAccessToken}
              secureTextEntry
              placeholder="Bearer Token Google Drive (opcional)"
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
                {syncingDrive
                  ? 'Sincronizando Drive...'
                  : 'Sincronizar Metadados & Fotos no Drive'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Sincronização Opcional em Nuvem via Supabase */}
          <View
            style={[
              styles.box,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.boxTitle, { color: colors.text }]}>
              Sincronização Supabase (Opcional)
            </Text>
            <Text style={[styles.metaNote, { color: colors.textMuted }]}>
              Sincroniza catálogo JSONB + bucket de fotos SHA-256 (veja docs/SUPABASE_SETUP.sql).
            </Text>

            <Text style={[styles.label, { color: colors.textSecondary }]}>URL do Projeto Supabase</Text>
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
              Supabase Anon Key (SecureStore)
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
                <Text style={[styles.label, { color: colors.textSecondary }]}>Chave de Sync</Text>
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
                <Text style={[styles.label, { color: colors.textSecondary }]}>Bucket de Fotos</Text>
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

          {/* PWA Desktop */}
          {Platform.OS === 'web' ? (
            <View
              style={[
                styles.box,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.boxTitle, { color: colors.text }]}>
                Aplicativo Desktop (PWA no PC)
              </Text>
              <Text style={[styles.metaNote, { color: colors.textMuted }]}>
                Instale o Katalogo como aplicativo independente no Windows/macOS/Linux para
                importar suas 170+ fotos em lote pelo computador.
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
        </View>
      </ScrollView>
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
  label: { fontSize: 12, fontWeight: '700' },
  metaNote: { fontSize: 12, lineHeight: 17 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flex1: { flex: 1, gap: 2 },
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
  primaryBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignSelf: 'flex-start' },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
});
