import React, { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { OnboardingModal } from '../components/OnboardingModal';
import { QuickSearchModal } from '../components/QuickSearchModal';
import { UpdateNotificationModal } from '../components/UpdateNotificationModal';
import { AppProvider, useApp } from '../context/AppContext';
import { ThemeProvider, useTheme } from '../theme';
import {
  hasCompletedOnboarding,
  markOnboardingCompleted,
  shouldAutoShowOnboarding,
} from '../utils/onboarding';
import { attachGlobalWebKeyboardListeners } from '../utils/webKeyboardShortcuts';

function RootNavigator() {
  const pathname = usePathname();
  const { colors, theme } = useTheme();
  const {
    ready,
    updateModalVisible,
    updateInfo,
    dismissUpdate,
    quickSearchVisible,
    openQuickSearch,
    closeQuickSearch,
    onboardingVisible,
    openOnboarding,
    closeOnboarding,
  } = useApp();

  useEffect(() => {
    return attachGlobalWebKeyboardListeners({
      onQuickSearch: openQuickSearch,
    });
  }, [openQuickSearch]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    hasCompletedOnboarding()
      .then((done) => {
        if (active && shouldAutoShowOnboarding(pathname, done)) {
          openOnboarding();
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ready, pathname, openOnboarding]);

  const handleFinishOnboarding = (skipped: boolean) => {
    closeOnboarding();
    void markOnboardingCompleted(skipped);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={theme.statusBarStyle} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="item/[id]"
          options={{
            title: 'Detalhes do Item',
            presentation: 'card',
          }}
        />
        <Stack.Screen name="privacy" options={{ headerShown: false }} />
        <Stack.Screen name="terms" options={{ headerShown: false }} />
      </Stack>
      <QuickSearchModal visible={quickSearchVisible} onClose={closeQuickSearch} />
      <OnboardingModal visible={onboardingVisible} onFinish={handleFinishOnboarding} />
      <UpdateNotificationModal
        visible={updateModalVisible}
        updateInfo={updateInfo}
        onDismiss={dismissUpdate}
      />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <ThemeProvider>
          <AppProvider>
            <RootNavigator />
          </AppProvider>
        </ThemeProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
