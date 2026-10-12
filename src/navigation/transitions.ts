import type { StackCardInterpolationProps, StackNavigationOptions } from 'expo-router/js-stack';
import { Easing } from 'react-native';

import { bezier, duration, motion, spring } from '@/theme/tokens';

/**
 * Screen transitions (DESIGN.md section 10). The JS stack is used so iOS and
 * Android move identically; platform-default animations are not used.
 */
const ease = (b: readonly [number, number, number, number]) =>
  Easing.bezier(b[0], b[1], b[2], b[3]);

const timing = (ms: number, curve: readonly [number, number, number, number]) => ({
  animation: 'timing' as const,
  config: { duration: ms, easing: ease(curve) },
});

/** Moments 1 and 16: moves in from the right 16px and fades in (`base`, `enter`). */
function forSlideFade({ current, next }: StackCardInterpolationProps) {
  return {
    cardStyle: {
      opacity: next
        ? next.progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
        : current.progress,
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [motion.travelScreen, 0],
          }),
        },
      ],
    },
  };
}

/** Moments 9 and 13 (pattern A): the flow grows from its control and settles with spring.morph. */
function forMorph({ current }: StackCardInterpolationProps) {
  return {
    cardStyle: {
      opacity: current.progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
      transform: [
        {
          scale: current.progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
        },
        {
          translateY: current.progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
        },
      ],
    },
  };
}

/** Moments 31 and 32, and every transition under Reduce Motion: opacity only. */
function forFade({ current }: StackCardInterpolationProps) {
  return { cardStyle: { opacity: current.progress } };
}

const base: StackNavigationOptions = {
  headerShown: false,
  cardStyle: { backgroundColor: '#000000' },
  cardOverlayEnabled: false,
  gestureEnabled: true,
};

export function screenTransition(reduced: boolean): StackNavigationOptions {
  if (reduced) return fadeTransition(true);
  return {
    ...base,
    cardStyleInterpolator: forSlideFade,
    transitionSpec: {
      open: timing(duration.base, bezier.enter),
      close: timing(duration.base, bezier.exit),
    },
  };
}

export function morphTransition(reduced: boolean): StackNavigationOptions {
  if (reduced) return fadeTransition(true);
  return {
    ...base,
    // No swipe-to-dismiss: a vertical swipe on the whole card took the list's scroll gesture.
    // These screens close with their own X or Back controls.
    gestureEnabled: false,
    cardStyleInterpolator: forMorph,
    transitionSpec: {
      open: { animation: 'spring', config: { ...spring.morph, overshootClamping: false } },
      close: timing(duration.base, bezier.exit),
    },
  };
}

export function fadeTransition(reduced: boolean): StackNavigationOptions {
  const ms = reduced ? duration.fast : duration.base;
  return {
    ...base,
    cardStyleInterpolator: forFade,
    transitionSpec: { open: timing(ms, bezier.standard), close: timing(ms, bezier.standard) },
  };
}
