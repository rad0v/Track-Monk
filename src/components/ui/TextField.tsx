import { forwardRef, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

import { Icon } from './Icon';
import { PressableDim } from './Pressable';
import { Text } from './Text';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string | null;
  hint?: { text: string; met: boolean };
  /** Shows a show/hide control with an accessible label (section 9). */
  password?: boolean;
  right?: React.ReactNode;
};

/**
 * Labeled input. The label is always visible (section 9). Focus outline fades in
 * (moment 6, `instant`). Errors appear next to the field: border and text fade in,
 * the error line moves 8px (moment 29). Paste and autofill work because the field
 * is a plain TextInput with the right content types.
 */
export const TextField = forwardRef<TextInput, Props>(function TextField(
  { label, error, hint, password, right, onFocus, onBlur, ...input },
  ref,
) {
  const m = useMotion();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const focus = useSharedValue(0);
  const err = useSharedValue(error ? 1 : 0);
  useEffect(() => {
    focus.value = m.timing(focused ? 1 : 0, duration.instant);
  }, [focused, m, focus]);
  useEffect(() => {
    err.value = m.timing(error ? 1 : 0, duration.fast);
  }, [error, m, err]);
  const border = useAnimatedStyle(() => ({
    borderColor:
      err.value > 0
        ? interpolateColor(err.value, [0, 1], [colors.border, colors.error])
        : interpolateColor(focus.value, [0, 1], [colors.border, colors.textMuted]),
    borderWidth: 1,
  }));

  return (
    <View style={styles.wrap}>
      <Text variant="eyebrow" nativeID={`${label}-label`}>
        {label}
      </Text>
      <Animated.View style={[styles.field, border]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityLabelledBy={`${label}-label`}
          accessibilityHint={error ?? undefined}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.textPrimary}
          cursorColor={colors.textPrimary}
          keyboardAppearance="dark"
          secureTextEntry={password ? hidden : undefined}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={styles.input}
          maxFontSizeMultiplier={1.8}
          {...input}
        />
        {password ? (
          <PressableDim
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            style={styles.eye}
          >
            <Icon name={hidden ? 'eye' : 'eyeOff'} size={20} color={colors.textMuted} />
          </PressableDim>
        ) : (
          right
        )}
      </Animated.View>
      {hint && !error ? (
        <View style={styles.hint}>
          <Icon name="check" size={14} color={hint.met ? colors.textPrimary : colors.textMuted} />
          <Text variant="caption" color={hint.met ? colors.textPrimary : colors.textMuted}>
            {hint.text}
          </Text>
        </View>
      ) : null}
      {error ? (
        <Animated.View entering={m.enterUp(-8, duration.fast)} style={styles.hint}>
          <Icon name="alert" size={14} color={colors.error} />
          <Text variant="caption" color={colors.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.control,
  },
  input: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 14,
    color: colors.textPrimary,
    fontFamily: fonts.body400,
    fontSize: 15,
  },
  eye: { width: 48, height: 50, alignItems: 'center', justifyContent: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
