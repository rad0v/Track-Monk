import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { colors, fonts, radius } from '@/theme/tokens';

/**
 * Large −/value/+ control for weight and reps (export "Log next set" panel).
 * The value is also a numeric field: tapping it selects the number so typing
 * replaces it ("clear on focus", section 6).
 */
export function Stepper({
  label,
  unitLabel,
  value,
  step,
  decimals,
  min = 0,
  max,
  onChange,
}: {
  label: string;
  unitLabel: string;
  value: number;
  step: number;
  decimals: boolean;
  min?: number;
  max: number;
  onChange: (v: number) => void;
}) {
  // Text being typed; null when not editing, so the field shows the current value.
  const [draft, setDraft] = useState<string | null>(null);

  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const commit = () => {
    if (draft === null) return;
    const parsed = Number(draft.replace(',', '.'));
    if (draft.trim() !== '' && Number.isFinite(parsed)) {
      onChange(clamp(decimals ? Math.round(parsed * 100) / 100 : Math.round(parsed)));
    }
    setDraft(null);
  };

  return (
    <View style={styles.wrap}>
      <Text variant="tableHead">{label}</Text>
      <View style={styles.box}>
        <PressableDim
          onPress={() => onChange(clamp(round(value - step)))}
          accessibilityLabel={`Decrease ${unitLabel} by ${step}`}
          style={styles.btn}
          hitSlop={4}
        >
          <Text style={styles.sign}>−</Text>
        </PressableDim>
        <TextInput
          value={draft ?? format(value)}
          onChangeText={setDraft}
          onFocus={() => setDraft(format(value))}
          onBlur={commit}
          onSubmitEditing={commit}
          selectTextOnFocus
          keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
          returnKeyType="done"
          keyboardAppearance="dark"
          accessibilityLabel={`${unitLabel}, ${format(value)}`}
          accessibilityHint="Double-tap to type a value"
          maxLength={decimals ? 7 : 3}
          maxFontSizeMultiplier={1.5}
          selectionColor={colors.textPrimary}
          style={styles.value}
        />
        <PressableDim
          onPress={() => onChange(clamp(round(value + step)))}
          accessibilityLabel={`Increase ${unitLabel} by ${step}`}
          style={styles.btn}
          hitSlop={4}
        >
          <Text style={styles.sign}>+</Text>
        </PressableDim>
      </View>
    </View>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;
const format = (v: number) => String(round(v));

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: 6 },
  box: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.background,
  },
  btn: { width: 48, alignItems: 'center', justifyContent: 'center' },
  sign: { fontSize: 22, fontFamily: fonts.body400 },
  value: {
    flex: 1,
    textAlign: 'center',
    color: colors.textPrimary,
    fontFamily: fonts.display600,
    fontSize: 24,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
});
