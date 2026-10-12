import { StyleSheet } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

import { Text } from './Text';

const pop = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: { opacity: 1, transform: [{ scale: 1 }] },
}).duration(duration.fast);

/** Text-only "PR" badge (section 6). Moment 5: scales 0.9 to 1 and fades in. */
export function PRBadge({ animate }: { animate?: boolean }) {
  const m = useMotion();
  return (
    <Animated.View
      entering={animate ? (m.reduced ? m.fadeIn() : pop) : undefined}
      style={styles.badge}
      accessible
      accessibilityLabel="Personal record"
    >
      <Text style={styles.label}>PR</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.chip,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.display700,
    fontSize: 10,
    letterSpacing: 0.4,
    color: colors.background,
  },
});
