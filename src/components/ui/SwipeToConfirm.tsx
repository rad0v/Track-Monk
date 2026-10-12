import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, ease, fonts, radius, spring } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';

const TRACK_H = 56;
const KNOB = 48;
const PAD = 4;
const THRESHOLD = 0.8;
const CHECK_LENGTH = 15;
const AnimatedPath = Animated.createAnimatedComponent(Path);

type Phase = 'idle' | 'saving' | 'done';

/**
 * Pattern C, moment 14: drag to confirm. The knob follows the finger 1:1 and a
 * fill follows it. Past 80% of the track: Medium haptic; on release the controls
 * fade (`fast`), a glow spreads (`slow`), the check draws (`slow`, `snap`) and the
 * label crossfades to the done label (`fast`); Success haptic when saved. Released
 * short of 80%, the knob returns with spring.morph and no haptic.
 *
 * Swipe is never the only way: screen readers get an "activate" action that
 * confirms directly, and screens also show a visible text button (section 6).
 */
export function SwipeToConfirm({
  label,
  doneLabel,
  accessibilityLabel,
  onConfirm,
  disabled,
}: {
  label: string;
  doneLabel: string;
  accessibilityLabel: string;
  /** Resolve when saved; reject to let the user try again. */
  onConfirm: () => Promise<void>;
  disabled?: boolean;
}) {
  const m = useMotion();
  const [width, setWidth] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const max = Math.max(0, width - KNOB - PAD * 2);
  const reduced = m.reduced; // plain value for the gesture worklets
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const crossed = useSharedValue(false);
  const glow = useSharedValue(0);
  const check = useSharedValue(0);

  const reset = () => {
    x.value = m.spring(0, 'morph');
    glow.value = 0;
    check.value = 0;
    setPhase('idle');
  };

  const confirm = async () => {
    if (phase !== 'idle' && phase !== 'saving') return;
    setPhase('saving');
    x.value = m.timing(max, duration.fast, ease.standard);
    try {
      await onConfirm();
      glow.value = m.timing(1, duration.slow, ease.enter);
      check.value = m.spring(1, 'snap');
      setPhase('done');
      haptic.success();
    } catch {
      reset();
    }
  };

  const pan = Gesture.Pan()
    .enabled(!disabled && phase === 'idle' && max > 0)
    .activeOffsetX(8)
    .failOffsetY([-16, 16])
    .onBegin(() => {
      start.value = x.value;
      crossed.value = false;
    })
    .onUpdate((e) => {
      const next = Math.min(max, Math.max(0, start.value + e.translationX));
      x.value = next;
      const over = next >= max * THRESHOLD;
      if (over && !crossed.value) {
        crossed.value = true;
        scheduleOnRN(haptic.medium);
      } else if (!over && crossed.value) {
        crossed.value = false;
      }
    })
    .onEnd(() => {
      if (x.value >= max * THRESHOLD) {
        scheduleOnRN(confirm);
      } else {
        x.value = reduced
          ? withTiming(0, { duration: duration.fast })
          : withSpring(0, spring.morph);
      }
    });

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
    opacity: interpolate(glow.value, [0, 0.4], [1, 0], 'clamp'),
  }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.value + KNOB + PAD }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: max > 0 ? interpolate(x.value, [0, max * THRESHOLD], [1, 0], 'clamp') : 1,
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value,
    transform: [{ scaleX: interpolate(glow.value, [0, 1], [0.6, 1]) }],
  }));
  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - check.value),
  }));

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={phase === 'done' ? doneLabel : accessibilityLabel}
        accessibilityHint={phase === 'done' ? undefined : 'Swipe right to confirm, or double-tap'}
        accessibilityState={{ disabled: !!disabled, busy: phase === 'saving' }}
        accessibilityActions={[{ name: 'activate', label: accessibilityLabel }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate' && !disabled) void confirm();
        }}
        style={[styles.track, disabled && styles.disabled]}
      >
        <Animated.View style={[styles.fill, fillStyle]} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.glow, glowStyle]} />
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.center, labelStyle]}
          pointerEvents="none"
        >
          <Text style={[styles.label, disabled && { color: colors.textMuted }]}>{label}</Text>
        </Animated.View>
        {phase === 'done' ? (
          <Animated.View
            entering={m.fadeIn(duration.fast)}
            style={[StyleSheet.absoluteFill, styles.doneRow]}
          >
            <Svg width={18} height={18} viewBox="0 0 16 16">
              <AnimatedPath
                d="M3 8.5l3 3 7-7"
                stroke={colors.accent}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                strokeDasharray={CHECK_LENGTH}
                animatedProps={checkProps}
              />
            </Svg>
            <Text style={[styles.label, { color: colors.accent }]}>{doneLabel}</Text>
          </Animated.View>
        ) : null}
        <Animated.View
          style={[styles.knob, knobStyle, disabled && { backgroundColor: colors.border }]}
        >
          <Icon
            name="chevronRight"
            size={20}
            color={disabled ? colors.textMuted : colors.background}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: {
    height: TRACK_H,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  disabled: { opacity: 0.6 },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  glow: {
    backgroundColor: colors.accentSurface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  center: { alignItems: 'center', justifyContent: 'center', paddingLeft: KNOB },
  doneRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { fontFamily: fonts.body600, fontSize: 15 },
  knob: {
    position: 'absolute',
    left: PAD - 1,
    width: KNOB,
    height: KNOB,
    borderRadius: radius.control - 1,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
