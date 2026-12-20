import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { UpdateNotificationModal } from '../components/UpdateNotificationModal';
import { AppProvider, useApp } from '../context/AppContext';
import { ThemeProvider, useTheme } from '../theme';

function RootNavigator() {
  const { colors, theme } = useTheme();
  const { updateModalVisible, updateInfo, dismissUpdate } = useApp();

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
      </Stack>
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
