import { forwardRef, type ReactNode } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import Animated from 'react-native-reanimated';

import type { CodeSent } from '@/auth/clerkFlows';
import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** Email or phone, the two ways to sign in and create an account. */
export const METHODS = ['Email', 'Phone'] as const;
export type Method = (typeof METHODS)[number];

/**
 * Second step of the code flows (phone sign-in, sign-up, new-device check, password
 * reset): says where the code went, takes it, and offers a new code or a way back.
 * `children` adds fields under the code, such as the new password on reset.
 */
export const CodeStep = forwardRef<
  TextInput,
  {
    sent: CodeSent;
    code: string;
    onChangeCode: (v: string) => void;
    error?: string;
    formError?: string | null;
    errorTitle: string;
    notice?: string | null;
    submitLabel: string;
    busy: boolean;
    onSubmit: () => void;
    onResend: () => void;
    backLabel: string;
    onBack: () => void;
    children?: ReactNode;
  }
>(function CodeStep(p, ref) {
  const m = useMotion();
  const where = p.sent.to ?? (p.sent.channel === 'email' ? 'your email' : 'your phone');
  return (
    <Animated.View entering={m.enterUp(8, duration.fast)} style={styles.code}>
      <Text variant="body" color={colors.textMuted}>
        {p.sent.channel === 'email' ? 'We emailed a code to ' : 'We texted a code to '}
        <Text variant="bodyMedium">{where}</Text>. Enter it below.
      </Text>
      {p.notice ? <Banner tone="success" title="Code sent" message={p.notice} /> : null}
      {p.formError ? <Banner tone="error" title={p.errorTitle} message={p.formError} /> : null}
      <TextField
        ref={ref}
        label="Code"
        value={p.code}
        onChangeText={(v) => p.onChangeCode(v.replace(/\D/g, '').slice(0, 6))}
        error={p.error}
        placeholder="6-digit code"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        returnKeyType="go"
        onSubmitEditing={p.onSubmit}
        autoFocus
      />
      {p.children}
      <Button
        label={p.submitLabel}
        size="form"
        onPress={p.onSubmit}
        loading={p.busy}
        style={{ marginTop: 6 }}
      />
      <View style={styles.codeLinks}>
        <TextButton label="Send a new code" size={13} disabled={p.busy} onPress={p.onResend} />
        <TextButton label={p.backLabel} size={13} muted disabled={p.busy} onPress={p.onBack} />
      </View>
    </Animated.View>
  );
});

export function OrDivider() {
  return (
    <View
      style={styles.or}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.line} />
      <Text variant="caption">or</Text>
      <View style={styles.line} />
    </View>
  );
}

/** "Explore the demo account" entry point (moment 32: press dim, Light haptic). */
export function DemoButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <PressableDim
      onPress={() => {
        haptic.light();
        onPress();
      }}
      disabled={disabled}
      accessibilityLabel="Explore the demo account"
      accessibilityHint="12 weeks of real training data, no sign-up"
      style={styles.demo}
    >
      <View style={{ gap: 2, flex: 1 }}>
        <Text variant="bodyMedium">Explore the demo account</Text>
        <Text style={{ fontSize: 11 }} color={colors.textMuted}>
          12 weeks of real training data, no sign-up
        </Text>
      </View>
      <Icon name="chevronRight" size={16} color={colors.textMuted} />
    </PressableDim>
  );
}

export type FieldError = { field: string; label: string; message: string; focus: () => void };

/**
 * Section 9: when a submit has several errors, focus moves to a summary at the
 * top that links to each field. Rendered with accessibilityRole="alert" so screen
 * readers announce it.
 */
export const ErrorSummary = forwardRef<View, { errors: FieldError[] }>(function ErrorSummary(
  { errors },
  ref,
) {
  const m = useMotion();
  return (
    <Animated.View entering={m.enterUp(-8, duration.fast)}>
      <View
        ref={ref}
        accessible
        accessibilityRole="alert"
        accessibilityLabel={`${errors.length} problems: ${errors.map((e) => e.message).join('. ')}`}
        style={styles.summary}
      >
        <View style={styles.summaryHead}>
          <Icon name="alert" size={16} color={colors.error} />
          <Text style={styles.summaryTitle}>Fix {errors.length} problems to continue</Text>
        </View>
        {errors.map((e) => (
          <PressableDim
            key={e.field}
            onPress={e.focus}
            accessibilityRole="link"
            hitSlop={6}
            style={styles.summaryLink}
          >
            <Text style={styles.summaryItem}>
              {e.label}: {e.message}
            </Text>
          </PressableDim>
        ))}
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  or: { marginVertical: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  demo: {
    marginTop: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.control,
  },
  summary: {
    gap: 6,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    backgroundColor: colors.errorSurface,
    borderRadius: radius.control,
    marginBottom: 16,
  },
  summaryHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryTitle: { fontFamily: fonts.body600, fontSize: 13, color: colors.error },
  summaryLink: { minHeight: 28, justifyContent: 'center' },
  summaryItem: { fontFamily: fonts.body500, fontSize: 13, textDecorationLine: 'underline' },
  code: { gap: 14 },
  codeLinks: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
