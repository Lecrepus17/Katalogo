import React, { useEffect, useMemo } from 'react';
import {
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  appUpdateService,
  UpdateCheckResult,
} from '../services/sync/AppUpdateService';
import { ThemeColors, ThemeVisualTokens, useTheme } from '../theme';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

export interface UpdateNotificationModalProps {
  visible: boolean;
  updateInfo: UpdateCheckResult | null;
  onDismiss: () => void | Promise<void>;
  onDownload?: () => void;
}

export const UpdateNotificationModal: React.FC<UpdateNotificationModalProps> = ({
  visible,
  updateInfo,
  onDismiss,
  onDownload,
}) => {
  const { colors, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, tokens), [colors, tokens]);

  useWebEscapeClose(visible && !updateInfo?.isMandatory, () => {
    void onDismiss();
  });

  // Intercepta botão físico de retorno no Android
  useEffect(() => {
    if (Platform.OS === 'web' || !visible) return;
    const onBackPress = () => {
      if (updateInfo?.isMandatory) {
        return true;
      }
      if (updateInfo?.latestVersion) {
        void appUpdateService.dismissUpdate(updateInfo.latestVersion);
      }
      void onDismiss();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [visible, updateInfo?.isMandatory, updateInfo?.latestVersion, onDismiss]);

  // Na Web/PWA, atualizações chegam automaticamente pelo servidor/Service Worker
  if (Platform.OS === 'web' || !visible || !updateInfo) {
    return null;
  }

  const {
    currentVersion,
    latestVersion,
    releaseName,
    releaseDate,
    changelog,
    downloadUrl,
    apkUrl,
    isMandatory,
  } = updateInfo;

  const handleDownload = async () => {
    if (onDownload) {
      onDownload();
    }
    await appUpdateService.openResilientApkDownload(apkUrl, downloadUrl);
  };

  const handleOpenLatestRelease = async () => {
    await appUpdateService.openLatestReleasePage(downloadUrl);
  };

  const handleDismiss = async () => {
    if (!isMandatory) {
      await appUpdateService.dismissUpdate(latestVersion);
      await onDismiss();
    }
  };

  let formattedDate: string | null = null;
  if (releaseDate) {
    const parsed = new Date(releaseDate);
    if (!Number.isNaN(parsed.getTime())) {
      formattedDate = parsed.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={isMandatory ? undefined : handleDismiss}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
        ]}
      >
        <View style={styles.card}>
          {/* Cabeçalho */}
          <View style={styles.header}>
            <View style={[styles.iconCircle, isMandatory && styles.iconCircleMandatory]}>
              <Ionicons
                name={isMandatory ? 'alert-circle' : 'cloud-download'}
                size={28}
                color={isMandatory ? colors.danger : colors.primary}
              />
            </View>

            <View style={styles.headerTextContainer}>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: isMandatory ? colors.dangerSoft : colors.primarySoft,
                      borderColor: isMandatory ? colors.danger : colors.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: isMandatory ? colors.danger : colors.primary },
                    ]}
                  >
                    {isMandatory ? 'ATUALIZAÇÃO OBRIGATÓRIA' : 'NOVA VERSÃO DISPONÍVEL'}
                  </Text>
                </View>
              </View>

              <Text style={styles.title} numberOfLines={2}>
                {releaseName || `Katalogo v${latestVersion}`}
              </Text>

              {formattedDate ? (
                <Text style={styles.releaseDate}>Lançado em: {formattedDate}</Text>
              ) : null}
            </View>
          </View>

          {/* Comparativo de Versão */}
          <View style={styles.versionRow}>
            <View style={styles.versionBox}>
              <Text style={styles.versionBoxLabel}>Sua Versão</Text>
              <Text style={styles.versionBoxValue}>v{currentVersion}</Text>
            </View>

            <Ionicons
              name="arrow-forward"
              size={18}
              color={colors.textMuted}
              style={styles.versionArrow}
            />

            <View style={[styles.versionBox, styles.versionBoxNew]}>
              <Text style={[styles.versionBoxLabel, { color: colors.primary }]}>
                Nova Versão
              </Text>
              <Text style={[styles.versionBoxValue, { color: colors.primary }]}>
                v{latestVersion}
              </Text>
            </View>
          </View>

          {isMandatory ? (
            <View style={styles.mandatoryAlert}>
              <Ionicons name="warning" size={16} color={colors.danger} />
              <Text style={styles.mandatoryAlertText}>
                Esta atualização é necessária para manter a compatibilidade do Katalogo e das
                suas coleções.
              </Text>
            </View>
          ) : null}

          {/* Lista de Novidades (Changelog) */}
          <Text style={styles.changelogHeader}>O que há de novo:</Text>
          <ScrollView style={styles.changelogScroll} showsVerticalScrollIndicator>
            {changelog.length > 0 ? (
              changelog.map((item, index) => (
                <View key={`${index}-${item.slice(0, 12)}`} style={styles.changelogItem}>
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={colors.primary}
                    style={styles.bulletIcon}
                  />
                  <Text style={styles.changelogText}>{item}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.changelogEmptyText}>
                Correções gerais, otimizações de performance e melhorias no Katalogo.
              </Text>
            )}
          </ScrollView>

          {/* Dica para Instalação de APK no Android */}
          <View style={styles.apkTipBox}>
            <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
            <Text style={styles.apkTipText}>
              No Android, toque no arquivo baixado para atualizar. Todas as suas coleções,
              fotos e configurações são preservadas!
            </Text>
          </View>

          {/* Ações */}
          <View style={styles.actions}>
            <TouchableOpacity
              testID="update-modal-download-btn"
              style={styles.downloadButton}
              onPress={handleDownload}
              activeOpacity={0.85}
            >
              <Ionicons
                name={apkUrl ? 'logo-android' : 'download-outline'}
                size={18}
                color={colors.primaryText}
              />
              <Text style={styles.downloadButtonText}>
                {apkUrl ? 'Baixar Nova Versão (APK)' : 'Baixar Nova Versão'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="update-modal-release-btn"
              style={styles.githubButton}
              onPress={handleOpenLatestRelease}
              activeOpacity={0.75}
            >
              <Ionicons name="logo-github" size={16} color={colors.textSecondary} />
              <Text style={styles.githubButtonText}>
                Abrir Release Mais Recente (GitHub)
              </Text>
            </TouchableOpacity>

            {!isMandatory ? (
              <TouchableOpacity
                testID="update-modal-dismiss-btn"
                style={styles.dismissButton}
                onPress={handleDismiss}
                activeOpacity={0.7}
              >
                <Text style={styles.dismissButtonText}>Lembrar mais tarde</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors: ThemeColors, tokens: ThemeVisualTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.78)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    card: {
      width: '100%',
      maxWidth: 480,
      backgroundColor: colors.surface,
      borderRadius: Math.max(tokens.boxRadius, 14),
      borderWidth: tokens.borderWidth,
      borderColor: colors.border,
      padding: 20,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.4,
      shadowRadius: 12,
      elevation: 8,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
      gap: 12,
    },
    iconCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.primary,
    },
    iconCircleMandatory: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.danger,
    },
    headerTextContainer: {
      flex: 1,
    },
    badgeRow: {
      flexDirection: 'row',
      marginBottom: 4,
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: tokens.chipRadius,
      borderWidth: 1,
    },
    statusBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    title: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      lineHeight: 22,
    },
    releaseDate: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    versionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderRadius: tokens.inputRadius,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 14,
      borderWidth: tokens.borderWidth,
      borderColor: colors.border,
    },
    versionBox: {
      alignItems: 'center',
      flex: 1,
    },
    versionBoxNew: {
      borderLeftWidth: 1,
      borderColor: colors.border,
    },
    versionArrow: {
      paddingHorizontal: 8,
    },
    versionBoxLabel: {
      fontSize: 11,
      color: colors.textMuted,
      textTransform: 'uppercase',
      fontWeight: '600',
      marginBottom: 2,
    },
    versionBoxValue: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    mandatoryAlert: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.dangerSoft,
      borderColor: colors.danger,
      borderWidth: 1,
      borderRadius: tokens.inputRadius,
      padding: 10,
      gap: 8,
      marginBottom: 14,
    },
    mandatoryAlertText: {
      flex: 1,
      fontSize: 12,
      color: colors.danger,
      lineHeight: 16,
      fontWeight: '600',
    },
    changelogHeader: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    changelogScroll: {
      maxHeight: 170,
      backgroundColor: colors.background,
      borderRadius: tokens.inputRadius,
      borderWidth: tokens.borderWidth,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 16,
    },
    changelogItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: 8,
      gap: 8,
    },
    bulletIcon: {
      marginTop: 2,
    },
    changelogText: {
      flex: 1,
      fontSize: 13,
      color: colors.text,
      lineHeight: 18,
    },
    changelogEmptyText: {
      fontSize: 13,
      color: colors.textMuted,
      fontStyle: 'italic',
      lineHeight: 18,
    },
    apkTipBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
      borderWidth: tokens.borderWidth,
      borderRadius: tokens.inputRadius,
      padding: 10,
      gap: 8,
      marginBottom: 16,
    },
    apkTipText: {
      flex: 1,
      fontSize: 11,
      color: colors.textSecondary,
      lineHeight: 15,
    },
    actions: {
      gap: 8,
    },
    downloadButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: tokens.buttonRadius,
      gap: 8,
    },
    downloadButtonText: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.primaryText,
    },
    githubButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: tokens.buttonRadius,
      backgroundColor: colors.surfaceElevated,
      borderWidth: tokens.borderWidth,
      borderColor: colors.border,
      gap: 6,
    },
    githubButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    dismissButton: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
    },
    dismissButtonText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
  });
