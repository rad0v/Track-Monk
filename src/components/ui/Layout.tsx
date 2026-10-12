import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, layout } from '@/theme/tokens';

import { Icon } from './Icon';
import { PressableDim } from './Pressable';
import { Text } from './Text';

/** 1px divider in `border` (section 4). */
export function Divider({ color = colors.border, style }: { color?: string; style?: ViewStyle }) {
  return <View style={[{ height: StyleSheet.hairlineWidth * 2, backgroundColor: color }, style]} />;
}

/**
 * Scrollable screen body: 20px sides, top padding below the status bar, and
 * bottom padding so content never sits behind the tab bar or a bottom button.
 */
export function Screen({
  children,
  topPadding = layout.topPadding,
  bottomInset = 24,
  contentStyle,
  ...scroll
}: ScrollViewProps & {
  children: ReactNode;
  topPadding?: number;
  bottomInset?: number;
  contentStyle?: ViewStyle;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        {
          paddingTop: Math.max(insets.top, 20) + topPadding - 20,
          paddingBottom: bottomInset,
          paddingLeft: layout.screenPadding + insets.left,
          paddingRight: layout.screenPadding + insets.right,
        },
        contentStyle,
      ]}
      {...scroll}
    >
      {children}
    </ScrollView>
  );
}

/** "‹ Workout" style back link from the export. */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableDim
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`Back to ${label}`}
      style={styles.back}
    >
      <Icon name="chevronLeft" size={18} color={colors.textMuted} />
      <Text style={{ fontSize: 14 }} color={colors.textMuted}>
        {label}
      </Text>
    </PressableDim>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  back: {
    alignSelf: 'flex-start',
    height: 44,
    marginLeft: -8,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
