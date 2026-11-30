import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ScreenCapture from 'expo-screen-capture';
import {
  useFonts,
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
} from '@expo-google-fonts/nunito';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import { EntriesProvider } from '../db/EntriesContext';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { AppLockProvider } from '../context/AppLockContext';

function RootNavigator() {
  const { colors, scheme } = useTheme();

  // Prevent screenshots and app-switcher previews on platforms that support it
  useEffect(() => {
    // Temporarily disabled for taking report screenshots:
    // ScreenCapture.preventScreenCaptureAsync().catch(() => {});
    ScreenCapture.allowScreenCaptureAsync().catch(() => {});
  }, []);

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.accent,
          headerTitleStyle: { color: colors.ink },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="entry/new" options={{ title: 'New entry', presentation: 'modal' }} />
        <Stack.Screen name="entry/[id]" options={{ title: 'Edit entry', presentation: 'modal' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy & Data', presentation: 'modal' }} />
        <Stack.Screen name="support" options={{ title: 'Support options', presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <EntriesProvider>
          <AppLockProvider>
            <ErrorBoundary>
              <RootNavigator />
            </ErrorBoundary>
          </AppLockProvider>
        </EntriesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
