import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, layout } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableDim } from './Pressable';
import { Text } from './Text';

const tabIcons: Record<string, IconName> = {
  index: 'tabWorkout',
  analysis: 'tabAnalysis',
  profile: 'profile',
};

/**
 * Three-tab bar from the export: black, 1px top border, icon over label. The
 * active tab is white and its label is bolder; inactive tabs are muted. Sits
 * above the home indicator / gesture area.
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const options = descriptors[route.key]?.options;
        const label = typeof options?.title === 'string' ? options.title : route.name;
        const color = focused ? colors.textPrimary : colors.textMuted;
        return (
          <TabButton
            key={route.key}
            label={label}
            icon={tabIcons[route.name] ?? 'tabWorkout'}
            color={color}
            focused={focused}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented)
                navigation.navigate(route.name, route.params);
            }}
          />
        );
      })}
    </View>
  );
}

export function TabButton({
  label,
  icon,
  color,
  focused,
  onPress,
}: {
  label: string;
  icon: IconName;
  color: string;
  focused: boolean;
  onPress: () => void;
}) {
  return (
    <PressableDim
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.tab}
      hitSlop={0}
    >
      <Icon name={icon} size={22} color={color} />
      <Text
        maxFontSizeMultiplier={1.4}
        style={{ fontSize: 11, color, fontFamily: focused ? fonts.body600 : fonts.body500 }}
      >
        {label}
      </Text>
    </PressableDim>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tab: {
    flex: 1,
    minHeight: layout.tabBarHeight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
