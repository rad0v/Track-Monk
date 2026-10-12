import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/ui/TabBar';
import { colors } from '@/theme/tokens';

/** Three tabs: Workout, Analysis, Profile (DESIGN.md section 4). */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Workout' }} />
      <Tabs.Screen name="analysis" options={{ title: 'Analysis' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
