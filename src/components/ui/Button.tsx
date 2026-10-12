import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { haptic } from '@/motion/haptics';
import { colors, fonts, radius } from '@/theme/tokens';

import { CrossfadeText } from './CrossfadeText';
import { PressableDim } from './Pressable';
import { Spinner } from './Spinner';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'outline' | 'text';
type Size = 'action' | 'form' | 'medium' | 'compact';

const heights: Record<Size, number> = { action: 56, form: 52, medium: 48, compact: 44 };

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  /** Section 10.2: primary presses are Light; Log set passes 'medium'. */
  haptics?: 'light' | 'medium' | 'none';
  icon?: ReactNode;
  /** Crossfade the label when it changes (moments 11, 20, 27). */
  crossfade?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'action',
  disabled,
  loading,
  haptics,
  icon,
  crossfade,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const inactive = disabled || loading;
  const fg = inactive
    ? colors.textMuted
    : variant === 'primary'
      ? colors.background
      : variant === 'text'
        ? colors.textMuted
        : colors.textPrimary;
  const kind = haptics ?? (variant === 'primary' ? 'light' : 'none');
  const textStyle = {
    fontFamily: variant === 'text' || variant === 'outline' ? fonts.body500 : fonts.body600,
    fontSize: size === 'compact' || size === 'medium' ? 14 : 15,
  };
  return (
    <PressableDim
      testID={testID}
      disabled={inactive}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={() => {
        if (kind === 'light') haptic.light();
        if (kind === 'medium') haptic.medium();
        onPress?.();
      }}
      style={[
        styles.base,
        { minHeight: heights[size] },
        variant === 'primary' && (inactive ? styles.primaryDisabled : styles.primary),
        variant === 'secondary' && styles.secondary,
        variant === 'outline' && styles.outline,
        variant === 'text' && styles.text,
        style,
      ]}
    >
      <View style={styles.row}>
        {loading ? <Spinner color={fg} /> : icon}
        {crossfade ? (
          <CrossfadeText tabular style={[textStyle, { color: fg }]}>
            {label}
          </CrossfadeText>
        ) : (
          <Text tabular style={[textStyle, { color: fg }]}>
            {label}
          </Text>
        )}
      </View>
    </PressableDim>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primary: { backgroundColor: colors.textPrimary },
  primaryDisabled: { backgroundColor: colors.surface },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outline: { borderWidth: 1, borderColor: colors.border },
  text: { paddingHorizontal: 8 },
});

/** Text button: "See all", "Forgot?", "Edit sets". White or muted text, no box. */
export function TextButton({
  label,
  onPress,
  muted,
  destructive,
  disabled,
  accessibilityLabel,
  size = 12,
}: {
  label: string;
  onPress: () => void;
  muted?: boolean;
  /** Delete, discard and similar actions are red. */
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  size?: number;
}) {
  return (
    <PressableDim
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityRole="link"
      hitSlop={14}
      style={{ minHeight: 24, justifyContent: 'center' }}
    >
      <Text
        style={{
          fontFamily: fonts.body500,
          fontSize: size,
          color: destructive ? colors.error : muted ? colors.textMuted : colors.textPrimary,
        }}
      >
        {label}
      </Text>
    </PressableDim>
  );
}
