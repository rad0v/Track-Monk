import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  Easing,
  type EasingFunction,
  type EasingFunctionFactory,
  FadeIn,
  FadeInDown,
  FadeInRight,
  FadeOut,
  ReduceMotion,
  withSpring,
  withTiming,
  type WithTimingConfig,
} from 'react-native-reanimated';

import { duration, ease, spring } from '@/theme/tokens';

/**
 * Tracks the system Reduce Motion setting and updates live when it changes.
 * (Reanimated's useReducedMotion reads it once and does not update.)
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduced(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

const fastFade: WithTimingConfig = {
  duration: duration.fast,
  easing: Easing.linear,
  reduceMotion: ReduceMotion.Never,
};

/**
 * Motion helpers that apply section 10.4: with Reduce Motion on, springs, slides,
 * staggers and morphs become a `fast` opacity fade. Movement goes through `travel()`
 * so it collapses to 0, and opacity still fades.
 *
 * We pass ReduceMotion.Never because Reanimated's default would skip the animation
 * entirely; the spec wants a short fade instead.
 */
export function useMotion() {
  const reduced = useReducedMotion();
  return useMemo(
    () => ({
      reduced,
      /** A timing animation using a section 10.1 duration and easing. */
      timing: (
        to: number,
        ms: number,
        easing: EasingFunction | EasingFunctionFactory = ease.standard,
      ) =>
        withTiming(
          to,
          reduced ? fastFade : { duration: ms, easing, reduceMotion: ReduceMotion.Never },
        ),
      /** A spring.morph or spring.snap animation. */
      spring: (to: number, name: keyof typeof spring) =>
        reduced
          ? withTiming(to, fastFade)
          : withSpring(to, { ...spring[name], reduceMotion: ReduceMotion.Never }),
      travel: (px: number) => (reduced ? 0 : px),
      delay: (ms: number) => (reduced ? 0 : ms),
      /** Layout-animation builders for mount/unmount fades. */
      fadeIn: (ms: number = duration.fast, delayMs = 0) =>
        FadeIn.duration(reduced ? duration.fast : ms).delay(reduced ? 0 : delayMs),
      fadeOut: (ms: number = duration.fast) => FadeOut.duration(reduced ? duration.fast : ms),
      /** Arrival: rise `px` and fade in (rows, banners, errors). */
      enterUp: (px: number, ms: number = duration.fast, delayMs = 0) =>
        reduced
          ? FadeIn.duration(duration.fast)
          : FadeInDown.duration(ms)
              .delay(delayMs)
              .withInitialValues({
                transform: [{ translateY: px }],
              }),
      /** Screen arrival (moments 1 and 16): from the right 16px, fading in, `enter` easing. */
      enterFromRight: (ms: number = duration.base) =>
        reduced
          ? FadeIn.duration(duration.fast)
          : FadeInRight.duration(ms)
              .easing(ease.enter)
              .withInitialValues({ transform: [{ translateX: 16 }] }),
    }),
    [reduced],
  );
}

export type Motion = ReturnType<typeof useMotion>;
