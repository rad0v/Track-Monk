import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import type { RecordItem } from '@/db/analysis';
import { formatDayMonth, formatSet } from '@/lib/format';
import { colors, fonts } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { unitWord } from '@/units/units';

/** Newest personal records, each linking to that lift's history (export "Recent records"). */
export function RecentRecords({ records }: { records: RecordItem[] }) {
  const { unit } = useUnits();
  return (
    <View accessibilityLabel="Recent records">
      <Text variant="eyebrow" style={{ marginBottom: 10 }} accessibilityRole="header">
        Recent records
      </Text>
      {records.length === 0 ? (
        <Text variant="body" color={colors.textMuted} style={styles.empty}>
          Records appear here when you lift more than you have before at the same reps.
        </Text>
      ) : null}
      {records.map((r) => (
        <PressableDim
          key={`${r.workoutId}-${r.exerciseId}`}
          onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: r.exerciseId } })}
          accessibilityRole="link"
          accessibilityLabel={`${r.exerciseName}, ${formatSet(r.weightKg, r.reps, unit)} ${unitWord(unit)} by reps, ${formatDayMonth(new Date(r.startedAt))}`}
          style={styles.row}
          hitSlop={0}
        >
          <Text style={styles.lift} numberOfLines={1}>
            {r.exerciseName}
          </Text>
          <Text tabular style={styles.set}>
            {formatSet(r.weightKg, r.reps, unit)}
          </Text>
          <Text tabular style={styles.date}>
            {formatDayMonth(new Date(r.startedAt))}
          </Text>
        </PressableDim>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  lift: { flex: 1, fontFamily: fonts.body500, fontSize: 14 },
  set: { fontFamily: fonts.display600, fontSize: 14 },
  date: { width: 56, textAlign: 'right', fontSize: 12, color: colors.textMuted },
});
