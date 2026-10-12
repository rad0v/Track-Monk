import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, radius } from '@/theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_LENGTH = 15; // length of "M3 8.5l3 3 7-7", rounded up

/**
 * 24px completion box. Moments 2 and 11: the box fills (`instant`), then the check
 * draws in (`snap`). Off is a muted outline, so state never relies on color alone.
 */
export function Checkbox({ checked, size = 24 }: { checked: boolean; size?: number }) {
  const m = useMotion();
  const fill = useSharedValue(checked ? 1 : 0);
  const draw = useSharedValue(checked ? 1 : 0);
  useEffect(() => {
    fill.value = m.timing(checked ? 1 : 0, duration.instant);
    draw.value = checked ? m.spring(1, 'snap') : m.timing(0, duration.instant);
  }, [checked, m, fill, draw]);
  const boxStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(fill.value, [0, 1], ['rgba(255,255,255,0)', '#ffffff']),
    borderColor: interpolateColor(fill.value, [0, 1], [colors.textMuted, colors.textPrimary]),
  }));
  const pathProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - draw.value),
  }));
  return (
    <Animated.View style={[styles.box, { width: size, height: size }, boxStyle]}>
      <Svg width={size * 0.58} height={size * 0.58} viewBox="0 0 16 16">
        <AnimatedPath
          d="M3 8.5l3 3 7-7"
          stroke={colors.background}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={CHECK_LENGTH}
          animatedProps={pathProps}
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.chip,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
