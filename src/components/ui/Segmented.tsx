import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

import { PressableDim } from './Pressable';
import { Text } from './Text';

const FRAME = 2 + 6; // 1px border + 3px padding on each side

/**
 * Segmented control (units kg/lb, analysis range). Moment 28 and 17: the highlight
 * slides to the new option (`fast`, `standard`). The selected label is also bolder.
 * With `stretch` the segments share the full width (the design's range selector).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  segmentWidth = 48,
  segmentHeight = 32,
  stretch,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel: string;
  segmentWidth?: number;
  segmentHeight?: number;
  stretch?: boolean;
}) {
  const m = useMotion();
  const [width, setWidth] = useState(0);
  const segW = stretch ? Math.max(0, (width - FRAME) / options.length) : segmentWidth;
  const index = Math.max(0, options.indexOf(value));
  const x = useSharedValue(index * segW);
  const mounted = useRef(false);
  const lastWidth = useRef(segW);
  useEffect(() => {
    // Snap on first render and when the width changes; animate only for a new selection.
    if (!mounted.current || lastWidth.current !== segW) {
      mounted.current = true;
      lastWidth.current = segW;
      x.value = index * segW;
      return;
    }
    x.value = m.timing(index * segW, duration.fast);
  }, [index, segW, m, x]);
  const highlight = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={stretch ? (e) => setWidth(e.nativeEvent.layout.width) : undefined}
      style={[styles.group, stretch && styles.stretch]}
    >
      <Animated.View
        style={[styles.highlight, { width: segW, height: segmentHeight }, highlight]}
      />
      {options.map((o) => {
        const on = o === value;
        return (
          <PressableDim
            key={o}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o}
            onPress={() => {
              if (on) return;
              haptic.selection();
              onChange(o);
            }}
            style={[styles.segment, { width: segW, height: segmentHeight }]}
          >
            <Text
              style={{
                fontSize: 13,
                fontFamily: on ? fonts.body600 : fonts.body500,
                color: on ? colors.background : colors.textMuted,
              }}
            >
              {o}
            </Text>
          </PressableDim>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    padding: 3,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  stretch: { alignSelf: 'stretch' },
  highlight: {
    position: 'absolute',
    top: 3,
    left: 3,
    borderRadius: radius.chip,
    backgroundColor: colors.textPrimary,
  },
  segment: { alignItems: 'center', justifyContent: 'center' },
});
