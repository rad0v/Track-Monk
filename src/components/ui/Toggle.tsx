import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration } from '@/theme/tokens';

import { PressableDim } from './Pressable';
import { Text } from './Text';

const TRACK_W = 48;
const KNOB = 22;
const PAD = 3;

/**
 * Labeled switch row (autosync). Moment 24: thumb slides and the track fades
 * (`fast`, `standard`). On uses the accent (section 2) and moves the knob, so
 * position also carries the state.
 */
export function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const m = useMotion();
  const t = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    t.value = m.timing(value ? 1 : 0, duration.fast);
  }, [value, m, t]);
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.border, colors.accent]),
  }));
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: t.value * (TRACK_W - KNOB - PAD * 2) }],
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.textMuted, colors.background]),
  }));
  return (
    <PressableDim
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.selection();
        onChange(!value);
      }}
      style={styles.row}
    >
      <View style={styles.texts}>
        <Text variant="bodyMedium">{label}</Text>
        {description ? <Text variant="caption">{description}</Text> : null}
      </View>
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </PressableDim>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 16 },
  texts: { flex: 1, gap: 2 },
  track: { width: TRACK_W, height: 28, borderRadius: 14, padding: PAD },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
});
