import { router, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { BackLink, Screen } from '@/components/ui/Layout';
import { MorphConfirm } from '@/components/ui/MorphConfirm';
import { PRBadge } from '@/components/ui/PRBadge';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useDatabase, useLiveQuery } from '@/data/DataProvider';
import type { Database } from '@/db/database';
import { recordsInWorkout } from '@/db/history';
import { recordLabel } from '@/db/records';
import {
  ActiveWorkoutExistsError,
  deleteWorkout,
  getWorkoutDetail,
  isWorkoutSynced,
  repeatWorkout,
} from '@/db/workouts';
import {
  durationMinutes,
  formatEyebrowDate,
  formatTime,
  formatVolume,
  formatWeight,
} from '@/lib/format';
import { haptic } from '@/motion/haptics';
import { colors, fonts } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { unitWord } from '@/units/units';

async function load(db: Database, id: string) {
  const detail = await getWorkoutDetail(db, id);
  if (!detail) return null;
  const [synced, records] = await Promise.all([isWorkoutSynced(db, id), recordsInWorkout(db, id)]);
  return { detail, synced, records };
}

/** "Past session" from the export: a read-only summary with its sync status. */
export default function PastSession() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDatabase();
  const { unit } = useUnits();
  const data = useLiveQuery((d) => load(d, id), [id]);

  if (data === undefined) return <View style={styles.screen} />;
  if (data === null) {
    return (
      <Screen topPadding={44} contentStyle={{ gap: 16 }}>
        <BackLink label="Workout" onPress={() => router.back()} />
        <Text variant="body" color={colors.textMuted}>
          This workout was deleted.
        </Text>
      </Screen>
    );
  }

  const { workout, exercises } = data.detail;
  const started = new Date(workout.started_at);
  const sets = exercises.flatMap((e) => e.sets);
  const volume = sets.reduce((v, s) => v + s.weight_kg * s.reps, 0);
  const prBySet = new Map(data.records.map((r) => [r.set_id, r]));
  const prExercises = new Set(data.records.map((r) => r.exercise_id));

  const repeat = async () => {
    try {
      await repeatWorkout(db, workout.id);
      haptic.light();
      router.navigate('/');
    } catch (e) {
      if (e instanceof ActiveWorkoutExistsError) {
        Alert.alert('A workout is in progress', 'Finish or discard it before starting another.');
      } else {
        Alert.alert("Couldn't start the workout", e instanceof Error ? e.message : String(e));
      }
    }
  };

  return (
    <Screen topPadding={44} bottomInset={32} contentStyle={styles.content}>
      <BackLink label="Workout" onPress={() => router.back()} />
      <View style={styles.header}>
        <View style={styles.headRow}>
          <Text variant="eyebrow">
            {formatEyebrowDate(started)} · {formatTime(started)}
          </Text>
          <View
            style={styles.status}
            accessible
            accessibilityLabel={data.synced ? 'Synced' : 'Saved on this phone, not synced yet'}
          >
            <Icon
              name={data.synced ? 'check' : 'phone'}
              size={14}
              color={data.synced ? colors.accent : colors.textMuted}
            />
            <Text variant="caption">{data.synced ? 'Synced' : 'Saved on this phone'}</Text>
          </View>
        </View>
        <Text variant="hero" accessibilityRole="header">
          {workout.name}
        </Text>
      </View>

      <View style={styles.stats}>
        <Stat
          label="Duration"
          value={String(durationMinutes(workout.started_at, workout.ended_at))}
          unit="min"
        />
        <Stat label="Volume" value={formatVolume(volume, unit)} unit={unit} border />
        <Stat label="Sets" value={String(sets.length)} border />
      </View>

      <View style={{ gap: 24 }}>
        {exercises.map((e, i) => (
          <View key={e.entry.id}>
            <View style={styles.exHead}>
              <Text tabular style={styles.index}>
                {String(i + 1).padStart(2, '0')}
              </Text>
              <PressableDim
                onPress={() =>
                  router.push({ pathname: '/exercise/[id]', params: { id: e.exercise.id } })
                }
                accessibilityRole="link"
                accessibilityLabel={`${e.exercise.name} history`}
                style={{ flex: 1 }}
                hitSlop={8}
              >
                <Text style={styles.exName}>{e.exercise.name}</Text>
              </PressableDim>
              {prExercises.has(e.exercise.id) ? <PRBadge /> : null}
            </View>
            <View
              style={styles.tableHead}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text variant="tableHead" style={{ width: 40 }}>
                Set
              </Text>
              <View style={{ flex: 1 }} />
              <Text variant="tableHead" style={styles.numCol}>
                {unit}
              </Text>
              <Text variant="tableHead" style={styles.repsCol}>
                Reps
              </Text>
            </View>
            {e.sets.map((s, j) => {
              const pr = prBySet.get(s.id);
              return (
                <View
                  key={s.id}
                  style={styles.setRow}
                  accessible
                  accessibilityLabel={`Set ${j + 1}, ${formatWeight(s.weight_kg, unit)} ${unitWord(unit)}, ${s.reps} reps${pr ? ', personal record' : ''}`}
                >
                  <Text tabular style={styles.setNo}>
                    {j + 1}
                  </Text>
                  <Text style={styles.note}>
                    {pr ? recordLabel(pr.kind, pr.weightKg, unit) : ''}
                  </Text>
                  <Text tabular style={[styles.value, styles.numCol]}>
                    {formatWeight(s.weight_kg, unit)}
                  </Text>
                  <Text tabular style={[styles.value, styles.repsCol]}>
                    {s.reps}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.actions}>
        <Button label="Repeat this workout" onPress={() => void repeat()} />
        <MorphConfirm
          label="Delete workout"
          question={`Delete ${workout.name} and its ${sets.length} sets? This also removes it from your other devices.`}
          confirmLabel="Delete"
          onConfirm={async () => {
            await deleteWorkout(db, workout.id);
            router.back();
          }}
        />
      </View>
    </Screen>
  );
}

function Stat({
  label,
  value,
  unit,
  border,
}: {
  label: string;
  value: string;
  unit?: string;
  border?: boolean;
}) {
  return (
    <View
      style={[styles.stat, border && styles.statBorder]}
      accessible
      accessibilityLabel={`${label} ${value} ${unit ?? ''}`}
    >
      <Text variant="caption">{label}</Text>
      <Text tabular style={styles.statValue} adjustsFontSizeToFit numberOfLines={1}>
        {value}
        {unit ? <Text style={styles.unit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 24, flexGrow: 1 },
  header: { gap: 6, marginTop: -8 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stats: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  stat: { flex: 1, paddingVertical: 14, gap: 4 },
  statBorder: { paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: colors.border },
  statValue: { fontFamily: fonts.display600, fontSize: 20 },
  unit: { fontFamily: fonts.display500, fontSize: 13, color: colors.textMuted },
  exHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8 },
  index: { fontFamily: fonts.display600, fontSize: 13, color: colors.textMuted },
  exName: { fontFamily: fonts.display600, fontSize: 16 },
  tableHead: { flexDirection: 'row', height: 24, alignItems: 'center' },
  numCol: { width: 64, textAlign: 'right' },
  repsCol: { width: 56, textAlign: 'right' },
  setRow: {
    flexDirection: 'row',
    minHeight: 40,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.surface,
  },
  setNo: { width: 40, fontFamily: fonts.display600, fontSize: 13, color: colors.textMuted },
  note: { flex: 1, fontSize: 11, color: colors.textMuted },
  value: { fontFamily: fonts.display600, fontSize: 15 },
  actions: { marginTop: 'auto', paddingTop: 8, gap: 8 },
});
