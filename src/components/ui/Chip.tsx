import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

import { PressableDim } from './Pressable';

/**
 * Filter chip. 36px tall, surface background; the active chip is white with black
 * text (section 6). Moment 10: active chip fades to white, label fades to black.
 * Selection is also shown by weight (600 vs 500), not color alone (section 9).
 */
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const m = useMotion();
  const t = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    t.value = m.timing(active ? 1 : 0, duration.fast);
  }, [active, m, t]);
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.surface, colors.textPrimary]),
    borderColor: interpolateColor(t.value, [0, 1], [colors.border, colors.textPrimary]),
  }));
  const text = useAnimatedStyle(() => ({
    color: interpolateColor(t.value, [0, 1], [colors.textMuted, colors.background]),
  }));
  return (
    <PressableDim
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      onPress={() => {
        if (!active) haptic.selection();
        onPress();
      }}
    >
      <Animated.View style={[styles.chip, box]}>
        <Animated.Text
          maxFontSizeMultiplier={1.6}
          style={[styles.label, { fontFamily: active ? fonts.body600 : fonts.body500 }, text]}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </PressableDim>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 13 },
});
