import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, ease, fonts, layout } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableDim } from './Pressable';
import { Text } from './Text';

export type TabKey = 'workout' | 'analysis' | 'profile';

/** The three main tabs. `path` is the address the tab is reached at. */
export const TABS: readonly { key: TabKey; path: string; label: string; icon: IconName }[] = [
  { key: 'workout', path: '/', label: 'Workout', icon: 'tabWorkout' },
  { key: 'analysis', path: '/analysis', label: 'Analysis', icon: 'tabAnalysis' },
  { key: 'profile', path: '/profile', label: 'Profile', icon: 'profile' },
];

/** The tab an address belongs to, or null when the address is not one of the three tabs. */
export const tabForPath = (pathname: string): TabKey | null =>
  TABS.find((t) => t.path === pathname)?.key ?? null;

/** Total height of the bar, including the bottom safe area and its top border. */
export const tabBarHeight = (bottomInset: number): number =>
  layout.tabBarHeight + Math.max(bottomInset, 8) + 1;

/**
 * Three-tab bar from the export: black, 1px top border, icon over label. The active tab is
 * white and its label is bolder; inactive tabs are muted.
 *
 * It sits above the whole stack, so it can slide away when a focused flow opens and back when
 * it closes (DESIGN.md moment 12). `visible` is false on any screen that is not one of the
 * three tabs. Hidden, it takes no touches.
 */
export function TabBar({
  active,
  visible,
  onSelect,
}: {
  active: TabKey;
  visible: boolean;
  onSelect: (path: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const m = useMotion();
  const height = tabBarHeight(insets.bottom);

  // Starts in its final place; only changes after that animate.
  const offset = useSharedValue(visible ? 0 : m.travel(height));
  const opacity = useSharedValue(visible ? 1 : 0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Showing arrives (`base`, `enter`); hiding leaves (`fast`, `exit`).
    const ms = visible ? duration.base : duration.fast;
    const curve = visible ? ease.enter : ease.exit;
    offset.value = m.timing(visible ? 0 : m.travel(height), ms, curve);
    opacity.value = m.timing(visible ? 1 : 0, ms, curve);
  }, [visible, height, m, offset, opacity]);

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[styles.wrap, slide]}
    >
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
        {TABS.map((t) => {
          const focused = active === t.key;
          const color = focused ? colors.textPrimary : colors.textMuted;
          return (
            <TabButton
              key={t.key}
              label={t.label}
              icon={t.icon}
              color={color}
              focused={focused}
              onPress={() => {
                if (!focused) onSelect(t.path);
              }}
            />
          );
        })}
      </View>
    </Animated.View>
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
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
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
