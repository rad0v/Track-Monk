import { Stack } from 'expo-router/js-stack';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { LoadingNote } from '@/components/ui/LoadingNote';
import { DataProvider } from '@/data/DataProvider';
import { useReducedMotion } from '@/motion/useMotion';
import { morphTransition, screenTransition } from '@/navigation/transitions';
import { SyncProvider } from '@/sync/SyncProvider';
import { colors } from '@/theme/tokens';
import { UnitsProvider } from '@/units/UnitsProvider';

/**
 * Signed-in area. Each account gets its own local database, so signing out never
 * deletes unsynced data and accounts never mix on a shared phone.
 */
export default function AppLayout() {
  const { userId, isDemo } = useAuth();
  const reduced = useReducedMotion();

  if (!userId) return null;
  return (
    <DataProvider
      key={userId}
      userId={userId}
      resetOnOpen={isDemo}
      fallback={
        <View style={styles.opening}>
          <LoadingNote title={isDemo ? 'Preparing the demo' : 'Opening your data'} />
        </View>
      }
    >
      <UnitsProvider mirror={!isDemo}>
        <SyncProvider>
          <Stack screenOptions={screenTransition(reduced)}>
            <Stack.Screen name="(tabs)" />
            {/* Focused flows: the tab bar is covered while they are open. */}
            <Stack.Screen name="add-exercise" options={morphTransition(reduced)} />
            <Stack.Screen name="finish" options={morphTransition(reduced)} />
            <Stack.Screen name="session/[id]" />
            <Stack.Screen name="exercise/[id]" />
            <Stack.Screen name="gallery" />
          </Stack>
        </SyncProvider>
      </UnitsProvider>
    </DataProvider>
  );
}

const styles = StyleSheet.create({
  opening: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24 },
});
