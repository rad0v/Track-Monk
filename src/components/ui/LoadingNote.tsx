import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, radius } from '@/theme/tokens';

import { Spinner } from './Spinner';
import { Text } from './Text';

/**
 * Tells the user that something is loading, so an empty screen is never mistaken for "no
 * data". The spinner turns (and stays still with Reduce Motion), and screen readers hear
 * the title and message when it appears.
 */
export function LoadingNote({ title, message }: { title: string; message?: string }) {
  const m = useMotion();
  return (
    <Animated.View
      entering={m.fadeIn(duration.base)}
      exiting={m.fadeOut(duration.fast)}
      style={styles.card}
      accessible
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityLabel={message ? `${title}. ${message}` : title}
    >
      <Spinner size={18} />
      <View style={styles.text}>
        <Text variant="bodyMedium">{title}</Text>
        {message ? <Text variant="caption">{message}</Text> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  text: { flex: 1, gap: 2 },
});
