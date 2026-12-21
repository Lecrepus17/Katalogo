import React from 'react';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LegalDocumentView } from '../components/LegalDocumentView';
import { useTheme } from '../theme';

export default function TermsScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      <LegalDocumentView
        docType="terms"
        showExternalLink={false}
        onSwitchDoc={(next) => {
          if (next === 'privacy') router.replace('/privacy');
        }}
        onBack={() => router.replace('/(tabs)')}
      />
    </SafeAreaView>
  );
}
