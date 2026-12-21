import React, { useEffect, useState } from 'react';
import { BackHandler, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

export interface OnboardingStep {
  id: string;
  icon: string;
  badge: string;
  title: string;
  description: string;
  tip: string;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'collections',
    icon: 'grid-outline',
    badge: '1 DE 4',
    title: 'Organize qualquer coleção',
    description:
      'Comece com Latinhas & Bebidas ou escolha Miniaturas, Moedas, Livros/Mangás ou crie seus próprios campos personalizados.',
    tip: 'Você pode compartilhar e importar templates inteiros por código.',
  },
  {
    id: 'market',
    icon: 'scan-outline',
    badge: '2 DE 4',
    title: 'Modo Mercado “Já Tenho?”',
    description:
      'No supermercado, digite, fale no microfone, escaneie o código de barras ou tire uma foto rápida para saber em segundos se o item já está na estante.',
    tip: 'Funciona 100% offline usando o índice local da sua coleção.',
  },
  {
    id: 'vision_batch',
    icon: 'sparkles-outline',
    badge: '3 DE 4',
    title: 'Cadastro por Foto IA & Lote',
    description:
      'Fotografe um item ou importe 170+ fotos de uma vez no PC. A IA identifica marca, sabor e volume automaticamente e evita duplicatas por hash SHA-256.',
    tip: 'No PC, use Ctrl+K em qualquer tela para busca global instantânea.',
  },
  {
    id: 'offline_sync',
    icon: 'cloud-done-outline',
    badge: '4 DE 4',
    title: 'Offline-First, PDF e Nuvem',
    description:
      'Seus dados ficam salvos no aparelho. Quando quiser, conecte o Google Drive para sincronizar celular e PC ou exporte backup completo .zip e catálogo PDF.',
    tip: 'Você pode rever este tour quando quiser em Ajustes.',
  },
];

interface OnboardingModalProps {
  visible: boolean;
  onFinish: (skipped: boolean) => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ visible, onFinish }) => {
  const { colors } = useTheme();
  const [stepIdx, setStepIdx] = useState(0);

  useWebEscapeClose(visible, () => onFinish(true));

  useEffect(() => {
    if (visible) setStepIdx(0);
  }, [visible]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onFinish(true);
      return true;
    });
    return () => sub.remove();
  }, [visible, onFinish]);

  if (!visible) return null;

  const step = ONBOARDING_STEPS[stepIdx];
  const isLast = stepIdx >= ONBOARDING_STEPS.length - 1;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => onFinish(true)}>
      <View style={styles.overlay}>
        <View
          testID="onboarding-modal"
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.topRow}>
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}
            >
              <Text style={[styles.badgeText, { color: colors.primary }]}>{step.badge}</Text>
            </View>
            <TouchableOpacity
              testID="onboarding-skip-btn"
              onPress={() => onFinish(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.skipText, { color: colors.textMuted }]}>Pular</Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.iconCircle,
              { backgroundColor: colors.primarySoft, borderColor: colors.primary },
            ]}
          >
            <Ionicons name={step.icon as any} size={36} color={colors.primary} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{step.title}</Text>
          <Text style={[styles.description, { color: colors.textSecondary }]}>
            {step.description}
          </Text>

          <View
            style={[
              styles.tipBox,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <Ionicons name="bulb-outline" size={16} color={colors.primary} />
            <Text style={[styles.tipText, { color: colors.textSecondary }]}>{step.tip}</Text>
          </View>

          <View style={styles.dotsRow}>
            {ONBOARDING_STEPS.map((s, idx) => (
              <View
                key={s.id}
                style={[
                  styles.dot,
                  {
                    backgroundColor: idx === stepIdx ? colors.primary : colors.border,
                    width: idx === stepIdx ? 22 : 8,
                  },
                ]}
              />
            ))}
          </View>

          <View style={styles.footerRow}>
            {stepIdx > 0 ? (
              <TouchableOpacity
                onPress={() => setStepIdx((prev) => Math.max(0, prev - 1))}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Voltar</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}

            <TouchableOpacity
              testID="onboarding-next-btn"
              onPress={() => {
                if (isLast) onFinish(false);
                else setStepIdx((prev) => prev + 1);
              }}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                {isLast ? 'Começar a Catalogar' : 'Próximo'}
              </Text>
              <Ionicons
                name={isLast ? 'checkmark' : 'arrow-forward'}
                size={16}
                color={colors.primaryText}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  skipText: { fontSize: 13, fontWeight: '700' },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  description: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  tipText: { flex: 1, fontSize: 12, lineHeight: 17 },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 2 },
  dot: { height: 8, borderRadius: 999 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
});
