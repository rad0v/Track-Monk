import { StyleSheet, View } from 'react-native';

import { Banner } from './ui/Banner';
import { Screen } from './ui/Layout';
import { Text } from './ui/Text';

/** Shown when the Supabase or Clerk environment variables are missing. */
export function SetupNeeded() {
  return (
    <Screen topPadding={96}>
      <View style={styles.stack}>
        <Text variant="hero">Connect Supabase and Clerk.</Text>
        <Text variant="body" color="#818181">
          This build is missing its Supabase project or Clerk keys, so sign-in and sync can&apos;t
          start.
        </Text>
        <Banner
          tone="warning"
          title="Not configured"
          message="Copy .env.example to .env.local, fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, run clerk env pull for EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, then restart with npx expo start --clear."
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: 16 } });
