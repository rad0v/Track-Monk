import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '@/components/ui/TabBar';
import { colors } from '@/theme/tokens';

/**
 * Three tabs: Workout, Analysis, Profile (DESIGN.md section 4). The bar itself is drawn by the
 * signed-in layout, above the stack, so it can slide away on focused screens. Each tab keeps
 * clear space at the bottom for it.
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: colors.background,
          paddingBottom: tabBarHeight(insets.bottom),
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Workout' }} />
      <Tabs.Screen name="analysis" options={{ title: 'Analysis' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
