import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { AppSplash, SPLASH_DURATION_MS, shouldShowSplash } from '@/components/AppSplash';
import { SetupNeeded } from '@/components/SetupNeeded';
import { supabaseConfigured } from '@/lib/supabase';
import { useReducedMotion } from '@/motion/useMotion';
import { fadeTransition } from '@/navigation/transitions';
import { fontAssets } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
/** False until .env.local has the Supabase and Clerk keys; the app shows setup steps. */
const configured = supabaseConfigured && /^pk_(test|live)_/.test(clerkKey);

void SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync(colors.background);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (ready && !configured) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="light" />
      {configured ? (
        // tokenCache keeps the Clerk session in the device's secure storage, so users
        // stay signed in across launches.
        <ClerkProvider publishableKey={clerkKey} tokenCache={tokenCache}>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </ClerkProvider>
      ) : (
        <SetupNeeded />
      )}
    </GestureHandlerRootView>
  );
}

/**
 * Signed-out users only reach the (auth) screens and signed-in users only reach
 * the app. Moment 31: signing in crossfades into the Workout tab.
 */
function RootNavigator() {
  const { userId, initializing } = useAuth();
  const reduced = useReducedMotion();
  // The startup splash runs for a fixed time, then stays until the app is ready.
  const [timeUp, setTimeUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTimeUp(true), SPLASH_DURATION_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={styles.fill}>
      {initializing ? null : (
        <Stack screenOptions={fadeTransition(reduced)}>
          <Stack.Protected guard={!!userId}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={!userId}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
      )}
      {shouldShowSplash(timeUp, initializing) ? <AppSplash /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1, backgroundColor: colors.background },
});
