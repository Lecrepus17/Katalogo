import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '../theme';

/**
 * Rota de retorno de deep links OAuth (ex.: Google Drive) para evitar tela de "Unmatched Route" no APK/Web.
 */
export default function OAuthRedirectScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  useEffect(() => {
    try {
      WebBrowser.maybeCompleteAuthSession();
    } catch {}

    const timer = setTimeout(() => {
      router.replace('/(tabs)/settings');
    }, 150);

    return () => clearTimeout(timer);
  }, [router]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        Concluindo autenticação...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  text: {
    fontSize: 14,
    fontWeight: '700',
  },
});
