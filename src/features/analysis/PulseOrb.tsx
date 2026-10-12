import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, ease } from '@/theme/tokens';

/**
 * Pattern D, moments 19 and 20: a small orb that pulses (scale 0.96 to 1.04, one loop
 * per `pulse`, `inOut`) while work is running. With Reduce Motion it stays still.
 */
export function PulseOrb({ size = 22 }: { size?: number }) {
  const { reduced } = useMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }
    const half = duration.pulse / 2;
    scale.value = 0.96;
    scale.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: half, easing: ease.inOut }),
        withTiming(0.96, { duration: half, easing: ease.inOut }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(scale);
  }, [reduced, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Working"
      style={{ width: size, height: size }}
    >
      <Animated.View
        style={[styles.orb, { width: size, height: size, borderRadius: size / 2 }, style]}
      >
        <View
          style={[styles.core, { width: size / 2, height: size / 2, borderRadius: size / 4 }]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.textMuted,
  },
  core: { backgroundColor: colors.textPrimary },
});
