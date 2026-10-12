import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { haptic } from '@/motion/haptics';
import { colors, fonts, radius } from '@/theme/tokens';

import { PressableDim } from './Pressable';
import { Text } from './Text';

/**
 * Pattern B, moment 15: a text button that turns into a confirmation sheet and back.
 * Haptics: Light on open, Warning on confirm. Used for discard and delete. The trigger is
 * red because it destroys data.
 *
 * Deliberately not animated. It used to morph with a layout animation and fade its content
 * in, and on Android pressing Keep could leave the container empty, so the button was gone
 * until the screen was reopened. Plain conditional rendering cannot do that.
 */
export function MorphConfirm({
  label,
  question,
  confirmLabel,
  cancelLabel = 'Keep',
  onConfirm,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <PressableDim
        onPress={() => {
          haptic.light();
          setOpen(true);
        }}
        accessibilityLabel={label}
        style={styles.trigger}
      >
        <Text style={styles.triggerLabel}>{label}</Text>
      </PressableDim>
    );
  }

  return (
    <View style={styles.sheet}>
      <Text style={styles.question} accessibilityRole="alert">
        {question}
      </Text>
      <View style={styles.actions}>
        <PressableDim
          onPress={() => setOpen(false)}
          accessibilityLabel={cancelLabel}
          style={[styles.action, styles.keep]}
        >
          <Text style={styles.actionLabel}>{cancelLabel}</Text>
        </PressableDim>
        <PressableDim
          disabled={busy}
          onPress={async () => {
            haptic.warning();
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
            }
          }}
          accessibilityLabel={confirmLabel}
          style={[styles.action, styles.confirm]}
        >
          <Text style={[styles.actionLabel, { color: colors.error }]}>{confirmLabel}</Text>
        </PressableDim>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: 16,
    gap: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  question: { fontFamily: fonts.body500, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 8 },
  action: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keep: { borderWidth: 1, borderColor: colors.border },
  confirm: {
    backgroundColor: colors.errorSurface,
    borderWidth: 1,
    borderColor: colors.errorBorder,
  },
  actionLabel: { fontFamily: fonts.body600, fontSize: 14 },
  trigger: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  triggerLabel: { fontFamily: fonts.body500, fontSize: 14, color: colors.error },
});
