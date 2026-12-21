import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Linking,
  Modal,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  buildGitHubIssueUrl,
  hasAcceptedSupportPrivacy,
  listLocalSupportTickets,
  openSupportEmailFallback,
  saveSupportPrivacyConsent,
  submitSupportTicket,
  SUPPORT_CATEGORY_META,
  SUPPORT_SEVERITY_LABELS,
} from '../services/support/SupportService';
import {
  SupportCategory,
  SupportDiagnostics,
  SupportSeverity,
  SupportTicketRecord,
} from '../services/support/types';
import { useTheme } from '../theme';
import { showAppAlert } from '../utils/alert';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

interface SupportCenterModalProps {
  visible: boolean;
  onClose: () => void;
  diagnostics: SupportDiagnostics;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  onOpenPrivacy?: () => void;
}

const CATEGORIES: SupportCategory[] = ['bug', 'vision_error', 'suggestion', 'contact'];
const SEVERITIES: SupportSeverity[] = ['low', 'medium', 'high'];

export const SupportCenterModal: React.FC<SupportCenterModalProps> = ({
  visible,
  onClose,
  diagnostics,
  supabaseUrl,
  supabaseAnonKey,
  onOpenPrivacy,
}) => {
  const { colors } = useTheme();
  const [category, setCategory] = useState<SupportCategory>('bug');
  const [severity, setSeverity] = useState<SupportSeverity>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contactReturn, setContactReturn] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<SupportTicketRecord[]>([]);

  useWebEscapeClose(visible, onClose);

  useEffect(() => {
    if (!visible) return;
    listLocalSupportTickets().then(setHistory).catch(() => {});
    hasAcceptedSupportPrivacy().then(setPrivacyAccepted).catch(() => {});
  }, [visible]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const handleSubmit = async () => {
    if (!privacyAccepted) {
      showAppAlert(
        'Consentimento necessário',
        'Confirme que concorda com a Política de Privacidade para enviar o relato.'
      );
      return;
    }
    setSubmitting(true);
    try {
      await saveSupportPrivacyConsent(true);
      const res = await submitSupportTicket(
        {
          category,
          severity,
          title,
          description,
          contactReturn,
          includeDiagnostics,
          diagnostics,
        },
        { supabaseUrl, supabaseAnonKey }
      );
      showAppAlert(res.ok ? 'Suporte Katalogo' : 'Atenção', res.message);
      if (res.ok) {
        setTitle('');
        setDescription('');
        const updated = await listLocalSupportTickets();
        setHistory(updated);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenGithub = async () => {
    try {
      await Linking.openURL(buildGitHubIssueUrl({ category, title, description }));
    } catch {}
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
            <Ionicons name="help-buoy-outline" size={20} color={colors.primary} />
            <Text style={[styles.headerTitle, { color: colors.text }]}>Central de Suporte</Text>
          </View>
          <TouchableOpacity
            testID="support-modal-close-btn"
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityLabel="Fechar central de suporte"
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.inner}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Tipo de solicitação</Text>
            <View style={styles.chipsWrap}>
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                const meta = SUPPORT_CATEGORY_META[cat];
                return (
                  <TouchableOpacity
                    key={cat}
                    testID={`support-category-${cat}`}
                    onPress={() => setCategory(cat)}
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
                      {meta.emoji} {meta.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Prioridade</Text>
            <View style={styles.chipsWrap}>
              {SEVERITIES.map((sev) => {
                const active = severity === sev;
                return (
                  <TouchableOpacity
                    key={sev}
                    onPress={() => setSeverity(sev)}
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
                      {SUPPORT_SEVERITY_LABELS[sev]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Título resumido</Text>
            <TextInput
              testID="support-title-input"
              value={title}
              onChangeText={setTitle}
              placeholder="Ex.: Scanner não foca em lata fosca"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>Descrição detalhada</Text>
            <TextInput
              testID="support-description-input"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              placeholder="Descreva o que aconteceu ou o que você gostaria de melhorar..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                styles.textArea,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Contato para retorno (opcional)
            </Text>
            <TextInput
              value={contactReturn}
              onChangeText={setContactReturn}
              placeholder="E-mail ou @discord"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <View
              style={[
                styles.toggleRow,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.flex1}>
                <Text style={[styles.toggleTitle, { color: colors.text }]}>
                  Anexar diagnóstico técnico
                </Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  v{diagnostics.appVersion} • {diagnostics.platform} • {diagnostics.collectionsCount}{' '}
                  col / {diagnostics.itemsCount} itens • IA: {diagnostics.aiProvider}
                </Text>
              </View>
              <Switch
                value={includeDiagnostics}
                onValueChange={setIncludeDiagnostics}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>

            <View style={styles.consentRow}>
              <Switch
                testID="support-privacy-switch"
                value={privacyAccepted}
                onValueChange={setPrivacyAccepted}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
              <Text style={[styles.meta, { color: colors.textSecondary, flex: 1 }]}>
                Concordo com o envio conforme a{' '}
                <Text
                  onPress={onOpenPrivacy}
                  style={{ color: colors.primary, fontWeight: '700' }}
                >
                  Política de Privacidade
                </Text>
                .
              </Text>
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                testID="support-submit-btn"
                disabled={submitting}
                onPress={handleSubmit}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="send-outline" size={16} color={colors.primaryText} />
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  {submitting ? 'Enviando...' : 'Enviar Chamado'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="support-github-btn"
                onPress={handleOpenGithub}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="logo-github" size={16} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>GitHub Issues</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => openSupportEmailFallback({ category, title, description })}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="mail-outline" size={16} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>E-mail</Text>
              </TouchableOpacity>
            </View>

            {history.length > 0 ? (
              <View style={[styles.historyBox, { borderTopColor: colors.border }]}>
                <Text style={[styles.label, { color: colors.text }]}>
                  Chamados recentes ({history.length})
                </Text>
                {history.slice(0, 5).map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.historyCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.historyTop}>
                      <Text style={[styles.historyProtocol, { color: colors.primary }]}>
                        {item.protocol}
                      </Text>
                      <Text style={[styles.meta, { color: colors.textMuted }]}>
                        {item.status === 'sent_remote' ? '✓ Enviado' : 'Salvo local'}
                      </Text>
                    </View>
                    <Text style={[styles.historyTitle, { color: colors.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                  </View>
                ))}
              </View>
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
  inner: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 10 },
  label: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  meta: { fontSize: 12, lineHeight: 16 },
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
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  toggleTitle: { fontSize: 13, fontWeight: '700' },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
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
  historyBox: { borderTopWidth: 1, paddingTop: 12, marginTop: 8, gap: 8 },
  historyCard: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 2 },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between' },
  historyProtocol: { fontSize: 11, fontWeight: '800' },
  historyTitle: { fontSize: 13, fontWeight: '700' },
});
