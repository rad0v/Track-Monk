import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

import { Checkbox } from './Checkbox';
import { PressableDim } from './Pressable';
import { Text } from './Text';

export type SetRowState = 'done' | 'current' | 'planned';

/** Column widths from the export: SET 40 · PREVIOUS 1fr · KG 64 · REPS 56 · check 36. */
function useColumns() {
  const { fontScale } = useWindowDimensions();
  const s = Math.min(Math.max(fontScale, 1), 1.6);
  return { set: 40 * s, kg: 64 * s, reps: 56 * s, check: 36 };
}

export function SetTableHeader({ unit, showCheck = true }: { unit: string; showCheck?: boolean }) {
  const c = useColumns();
  return (
    <View
      style={[styles.row, styles.header]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text variant="tableHead" style={{ width: c.set }}>
        Set
      </Text>
      <Text variant="tableHead" style={styles.flex}>
        Previous
      </Text>
      <Text variant="tableHead" style={[styles.num, { width: c.kg }]}>
        {unit}
      </Text>
      <Text variant="tableHead" style={[styles.num, { width: c.reps }]}>
        Reps
      </Text>
      {showCheck ? <View style={{ width: c.check }} /> : null}
    </View>
  );
}

/**
 * The most-used component (section 6). Previous performance is muted so the user
 * can match or beat it. The current row is highlighted with a surface fill and an
 * outline (moment 6), so the active row is visible without color alone.
 * Moment 3: a new row slides up 8px and fades in.
 */
export function SetRow({
  n,
  previous,
  weight,
  reps,
  state,
  unit,
  onPress,
  onToggle,
  animateIn,
}: {
  n: number;
  previous: string | null;
  weight: string;
  reps: string;
  state: SetRowState;
  unit: string;
  onPress?: () => void;
  onToggle?: () => void;
  animateIn?: boolean;
}) {
  const m = useMotion();
  const c = useColumns();
  const current = state === 'current';
  const done = state === 'done';
  const label = `Set ${n}, ${weight} ${unit} by ${reps} reps${previous ? `, previous ${previous}` : ''}, ${
    done ? 'logged' : current ? 'next to log' : 'not logged'
  }`;
  return (
    <Animated.View
      entering={animateIn ? m.enterUp(8, duration.fast) : undefined}
      style={current ? styles.currentWrap : styles.doneWrap}
    >
      <PressableDim
        onPress={onPress}
        accessibilityLabel={label}
        accessibilityHint={onPress ? 'Edit this set' : undefined}
        accessibilityState={{ selected: current, checked: done }}
        // The row is one accessible element, so the checkbox is offered as an action.
        accessibilityActions={
          onToggle ? [{ name: 'toggle', label: done ? 'Mark as not done' : 'Log set' }] : undefined
        }
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'toggle') onToggle?.();
        }}
        style={[styles.row, styles.body]}
        hitSlop={0}
      >
        <Text
          tabular
          style={[
            styles.setNo,
            { width: c.set, color: current ? colors.textPrimary : colors.textMuted },
          ]}
        >
          {n}
        </Text>
        <Text tabular style={[styles.flex, styles.prev]} numberOfLines={1}>
          {previous ?? '—'}
        </Text>
        <Text tabular style={[styles.num, styles.value, { width: c.kg }]}>
          {weight}
        </Text>
        <Text tabular style={[styles.num, styles.value, { width: c.reps }]}>
          {reps}
        </Text>
        <PressableDim
          onPress={onToggle}
          disabled={!onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={done ? `Mark set ${n} as not done` : `Log set ${n}`}
          hitSlop={10}
          style={[styles.check, { width: c.check }]}
        >
          <Checkbox checked={done} />
        </PressableDim>
      </PressableDim>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  header: { height: 28 },
  body: { minHeight: 48 },
  flex: { flex: 1 },
  num: { textAlign: 'right' },
  setNo: { fontFamily: fonts.display600, fontSize: 14 },
  prev: { fontFamily: fonts.body400, fontSize: 13, color: colors.textMuted },
  value: { fontFamily: fonts.display600, fontSize: 16 },
  check: { alignItems: 'flex-end', justifyContent: 'center', minHeight: 44 },
  doneWrap: { borderTopWidth: 1, borderTopColor: colors.surface },
  currentWrap: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.textMuted,
    borderRadius: radius.control,
  },
});
