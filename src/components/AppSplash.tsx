import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { duration, em, fonts, motion, colors } from '@/theme/tokens';

import { Icon } from './ui/Icon';
import { Text } from './ui/Text';

/** How long the startup splash stays on screen (fixed, per the spec). */
export const SPLASH_DURATION_MS = 1200;

/**
 * The splash stays up until its fixed time has passed AND the app is ready (sign-in state
 * known). It never leaves an empty screen behind, and it never goes early.
 */
export const shouldShowSplash = (timeUp: boolean, initializing: boolean): boolean =>
  !(timeUp && !initializing);

/**
 * Startup splash: the logo fades in, then the wordmark rises into place. It takes over from
 * the native splash as soon as it is on screen, so there is no gap or flash between them.
 * With Reduce Motion the movement is removed and only the fades remain.
 */
export function AppSplash() {
  const m = useMotion();

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <Animated.View
      exiting={m.fadeOut(duration.fast)}
      style={styles.root}
      accessible
      accessibilityLabel="Track-Monk"
    >
      <Animated.View entering={m.fadeIn(duration.base)}>
        <Icon name="logo" size={64} />
      </Animated.View>
      <Animated.View entering={m.enterUp(motion.travelControl, duration.base, 120)}>
        <Text style={styles.wordmark}>TRACK-MONK</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  wordmark: { fontFamily: fonts.display700, fontSize: 18, letterSpacing: em(0.14, 18) },
});
