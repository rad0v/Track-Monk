import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius, spring } from '@/theme/tokens';

import { PressableDim } from './Pressable';
import { Text } from './Text';

const morph = LinearTransition.springify()
  .damping(spring.morph.damping)
  .stiffness(spring.morph.stiffness)
  .mass(spring.morph.mass);

/**
 * Pattern B, moment 15: a text button that morphs into a confirmation sheet.
 * Content fades in with a 40ms stagger; Keep (cancel) reverses the morph.
 * Haptics: Light on open, Warning on confirm. Used for discard and delete.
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
  const m = useMotion();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <Animated.View
      layout={m.reduced ? undefined : morph}
      style={[styles.wrap, open && styles.sheet]}
    >
      {open ? (
        <View style={styles.sheetBody}>
          <Animated.View entering={m.fadeIn(duration.fast)}>
            <Text style={styles.question} accessibilityRole="alert">
              {question}
            </Text>
          </Animated.View>
          <Animated.View entering={m.fadeIn(duration.fast, m.delay(40))} style={styles.actions}>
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
          </Animated.View>
        </View>
      ) : (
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
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.card, overflow: 'hidden' },
  sheet: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  sheetBody: { padding: 16, gap: 14 },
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
  triggerLabel: { fontFamily: fonts.body500, fontSize: 14, color: colors.textMuted },
});
