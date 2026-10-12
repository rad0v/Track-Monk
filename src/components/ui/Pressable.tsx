import { forwardRef } from 'react';
import {
  Pressable as RNPressable,
  type PressableProps,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { duration, motion } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

/**
 * Press feedback per section 10.1: dim to 85% opacity on press (instant),
 * return to full opacity (fast). Size and position never change. Opacity
 * feedback is not "motion", so it stays on with Reduce Motion.
 */
export type PressableDimProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

export const PressableDim = forwardRef<View, PressableDimProps>(function PressableDim(
  { onPressIn, onPressOut, style, disabled, hitSlop, ...rest },
  ref,
) {
  const opacity = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <AnimatedPressable
      ref={ref}
      accessibilityRole="button"
      disabled={disabled}
      hitSlop={hitSlop ?? 8}
      onPressIn={(e) => {
        opacity.value = withTiming(motion.pressOpacity, { duration: duration.instant });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        opacity.value = withTiming(1, { duration: duration.fast });
        onPressOut?.(e);
      }}
      style={[style, animated]}
      {...rest}
    />
  );
});
