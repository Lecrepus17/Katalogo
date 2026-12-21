import React from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  LEGAL_DOCS_UPDATED_AT,
  LEGAL_URLS,
  LegalDocType,
  PRIVACY_POLICY_SECTIONS,
  TERMS_OF_SERVICE_SECTIONS,
} from '../data/legalDocs';
import { useTheme } from '../theme';

interface LegalDocumentViewProps {
  docType: LegalDocType;
  onSwitchDoc?: (next: LegalDocType) => void;
  onBack?: () => void;
  showExternalLink?: boolean;
}

export const LegalDocumentView: React.FC<LegalDocumentViewProps> = ({
  docType,
  onSwitchDoc,
  onBack,
  showExternalLink = true,
}) => {
  const { colors } = useTheme();
  const isPrivacy = docType === 'privacy';
  const title = isPrivacy ? 'Política de Privacidade (LGPD)' : 'Termos de Serviço';
  const subtitle = isPrivacy
    ? 'Conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018)'
    : 'Condições de uso do Katalogo (Android, Web e Desktop PWA)';
  const sections = isPrivacy ? PRIVACY_POLICY_SECTIONS : TERMS_OF_SERVICE_SECTIONS;
  const externalUrl = isPrivacy ? LEGAL_URLS.privacy : LEGAL_URLS.terms;

  const handleOpenExternal = async () => {
    try {
      await Linking.openURL(externalUrl);
    } catch {}
  };

  const handleContactEmail = async () => {
    try {
      await Linking.openURL(
        `mailto:${LEGAL_URLS.contactEmail}?subject=Privacidade%20-%20Katalogo`
      );
    } catch {}
  };

  return (
    <View style={[styles.wrapper, { backgroundColor: colors.background }]} testID={`legal-doc-view-${docType}`}>
      <View
        style={[
          styles.switchBar,
          { borderBottomColor: colors.border, backgroundColor: colors.surface },
        ]}
      >
        <TouchableOpacity
          testID="legal-switch-privacy-btn"
          style={[
            styles.switchBtn,
            {
              borderColor: isPrivacy ? colors.primary : colors.border,
              backgroundColor: isPrivacy ? colors.primarySoft : colors.surfaceElevated,
            },
          ]}
          onPress={() => onSwitchDoc?.('privacy')}
          accessibilityRole="tab"
          accessibilityState={{ selected: isPrivacy }}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={15}
            color={isPrivacy ? colors.primary : colors.textMuted}
          />
          <Text
            style={[
              styles.switchBtnText,
              { color: isPrivacy ? colors.text : colors.textSecondary },
            ]}
          >
            Privacidade (LGPD)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="legal-switch-terms-btn"
          style={[
            styles.switchBtn,
            {
              borderColor: !isPrivacy ? colors.primary : colors.border,
              backgroundColor: !isPrivacy ? colors.primarySoft : colors.surfaceElevated,
            },
          ]}
          onPress={() => onSwitchDoc?.('terms')}
          accessibilityRole="tab"
          accessibilityState={{ selected: !isPrivacy }}
        >
          <Ionicons
            name="document-text-outline"
            size={15}
            color={!isPrivacy ? colors.primary : colors.textMuted}
          />
          <Text
            style={[
              styles.switchBtnText,
              { color: !isPrivacy ? colors.text : colors.textSecondary },
            ]}
          >
            Termos de Serviço
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator
      >
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.heroTitleRow}>
            <View
              style={[
                styles.heroBadge,
                { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}
            >
              <Ionicons
                name={isPrivacy ? 'lock-closed-outline' : 'reader-outline'}
                size={20}
                color={colors.primary}
              />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.heroTitle, { color: colors.text }]} accessibilityRole="header">
                {title}
              </Text>
              <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
                {subtitle}
              </Text>
            </View>
          </View>

          <View style={[styles.metaBar, { backgroundColor: colors.surfaceElevated }]}>
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              Atualizado em: <Text style={{ color: colors.text, fontWeight: '700' }}>{LEGAL_DOCS_UPDATED_AT}</Text>
            </Text>
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              Contato: <Text style={{ color: colors.text, fontWeight: '700' }}>{LEGAL_URLS.contactEmail}</Text>
            </Text>
          </View>

          <View style={styles.heroActionsRow}>
            <TouchableOpacity
              testID="legal-contact-email-btn"
              style={[
                styles.heroActionBtn,
                { borderColor: colors.primary, backgroundColor: colors.primarySoft },
              ]}
              onPress={handleContactEmail}
            >
              <Ionicons name="mail-outline" size={14} color={colors.primary} />
              <Text style={[styles.heroActionText, { color: colors.primary }]}>Contato</Text>
            </TouchableOpacity>

            {showExternalLink && Platform.OS !== 'web' ? (
              <TouchableOpacity
                testID="legal-open-web-url-btn"
                style={[
                  styles.heroActionBtn,
                  { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                ]}
                onPress={handleOpenExternal}
              >
                <Ionicons name="open-outline" size={14} color={colors.primary} />
                <Text style={[styles.heroActionText, { color: colors.primary }]}>Versão Web</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {sections.map((section) => (
          <View
            key={section.title}
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
              {section.title}
            </Text>
            {section.paragraphs.map((p, idx) => (
              <Text key={idx} style={[styles.paragraph, { color: colors.textSecondary }]}>
                {p}
              </Text>
            ))}
            {section.bullets && section.bullets.length > 0 ? (
              <View style={styles.bulletList}>
                {section.bullets.map((b, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Text style={[styles.bulletDot, { color: colors.primary }]}>•</Text>
                    <Text style={[styles.bulletText, { color: colors.textSecondary }]}>{b}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}

        {onBack ? (
          <TouchableOpacity
            testID="legal-doc-back-btn"
            style={[styles.backBtn, { backgroundColor: colors.primary }]}
            onPress={onBack}
          >
            <Ionicons name="arrow-back" size={16} color={colors.primaryText} />
            <Text style={[styles.backBtnText, { color: colors.primaryText }]}>
              Voltar ao Katalogo
            </Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  flex1: { flex: 1 },
  switchBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  switchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  switchBtnText: { fontSize: 12, fontWeight: '700' },
  scroll: { flex: 1 },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
    maxWidth: 780,
    width: '100%',
    alignSelf: 'center',
  },
  heroCard: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 10 },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 17, fontWeight: '800' },
  heroSubtitle: { fontSize: 12, marginTop: 2 },
  metaBar: { borderRadius: 8, padding: 10, gap: 4 },
  metaText: { fontSize: 11.5 },
  heroActionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  heroActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  heroActionText: { fontSize: 12, fontWeight: '700' },
  sectionCard: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  paragraph: { fontSize: 12.5, lineHeight: 19 },
  bulletList: { gap: 6, marginTop: 2 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bulletDot: { fontSize: 14, lineHeight: 19, fontWeight: '900' },
  bulletText: { flex: 1, fontSize: 12.5, lineHeight: 19 },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 4,
  },
  backBtnText: { fontSize: 13, fontWeight: '800' },
});
