import React from 'react';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LegalDocumentView } from '../components/LegalDocumentView';
import { useTheme } from '../theme';

export default function PrivacyScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      <LegalDocumentView
        docType="privacy"
        showExternalLink={false}
        onSwitchDoc={(next) => {
          if (next === 'terms') router.replace('/terms');
        }}
        onBack={() => router.replace('/(tabs)')}
      />
    </SafeAreaView>
  );
}
