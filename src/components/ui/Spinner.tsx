import { useEffect } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors } from '@/theme/tokens';

import { Icon } from './Icon';

/** Moment 22: linear rotation, 800ms per turn. With Reduce Motion it stays still. */
export function Spinner({
  size = 16,
  color = colors.textPrimary,
}: {
  size?: number;
  color?: string;
}) {
  const { reduced } = useMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    turn.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(turn);
  }, [reduced, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return (
    <Animated.View style={style} accessibilityLabel="Working" accessibilityRole="progressbar">
      <Icon name="sync" size={size} color={color} />
    </Animated.View>
  );
}
