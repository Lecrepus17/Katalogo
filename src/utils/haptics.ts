import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { DuplicateVerdict } from '../types/collection';

/**
 * Dispara feedback tátil de impacto leve/médio/forte (Android/iOS apenas).
 */
export function triggerHapticImpact(style: 'light' | 'medium' | 'heavy' = 'medium'): void {
  if (Platform.OS === 'web') return;
  try {
    const map = {
      light: Haptics.ImpactFeedbackStyle.Light,
      medium: Haptics.ImpactFeedbackStyle.Medium,
      heavy: Haptics.ImpactFeedbackStyle.Heavy,
    };
    Haptics.impactAsync(map[style]).catch(() => {});
  } catch {}
}

/**
 * Dispara feedback tátil de notificação do sistema (Android/iOS apenas).
 */
export function triggerHapticNotification(kind: 'success' | 'warning' | 'error'): void {
  if (Platform.OS === 'web') return;
  try {
    const map = {
      success: Haptics.NotificationFeedbackType.Success,
      warning: Haptics.NotificationFeedbackType.Warning,
      error: Haptics.NotificationFeedbackType.Error,
    };
    Haptics.notificationAsync(map[kind]).catch(() => {});
  } catch {}
}

/**
 * Feedback tátil contextual para o resultado da consulta "Já Tenho?":
 * - Já possui / parecida -> alerta duplo (`warning`)
 * - Inédita / está na Wishlist -> confirmação (`success`)
 */
export function triggerDuplicateVerdictHaptic(verdict: DuplicateVerdict): void {
  if (verdict === 'exact_owned' || verdict === 'similar_warning') {
    triggerHapticNotification('warning');
  } else {
    triggerHapticNotification('success');
  }
}
