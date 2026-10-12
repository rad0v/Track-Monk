import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Banner } from '@/components/ui/Banner';
import { TextButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { BackLink, Screen } from '@/components/ui/Layout';
import { MorphConfirm } from '@/components/ui/MorphConfirm';
import { PRBadge } from '@/components/ui/PRBadge';
import { PressableDim } from '@/components/ui/Pressable';
import { SwipeToConfirm } from '@/components/ui/SwipeToConfirm';
import { Text } from '@/components/ui/Text';
import { useDatabase, useLiveQuery } from '@/data/DataProvider';
import type { Database } from '@/db/database';
import { recordsInWorkout } from '@/db/history';
import { recordLabel } from '@/db/records';
import {
  deleteWorkout,
  finishWorkout,
  getActiveWorkout,
  getWorkoutDetail,
  listCompletedWorkouts,
} from '@/db/workouts';
import {
  formatClock,
  formatSet,
  formatShortDate,
  formatTime,
  formatVolume,
  plural,
} from '@/lib/format';
import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, staggerDelay } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';

async function loadSummary(db: Database) {
  const active = await getActiveWorkout(db);
  if (!active) return null;
  const detail = (await getWorkoutDetail(db, active.id))!;
  const exercises = detail.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.completed_at) }))
    .filter((e) => e.sets.length > 0);
  const volume = exercises.reduce(
    (v, e) => v + e.sets.reduce((a, s) => a + s.weight_kg * s.reps, 0),
    0,
  );
  const setCount = exercises.reduce((n, e) => n + e.sets.length, 0);
  const records = await recordsInWorkout(db, active.id);
  const previous = (await listCompletedWorkouts(db, { limit: 50 })).find(
    (w) => w.name === active.name,
  );
  return { workout: active, exercises, volume, setCount, records, previous };
}

/** "Finish workout" from the export. Moment 13: opens as a morph; items stagger in. */
export default function Finish() {
  const db = useDatabase();
  const m = useMotion();
  const { unit } = useUnits();
  const live = useLiveQuery(loadSummary, []);
  const [saved, setSaved] = useState(false);
  // Once saved, the workout is no longer active; keep showing what was saved.
  const [frozen, setFrozen] = useState<Awaited<ReturnType<typeof loadSummary>>>(null);
  const summary = frozen ?? live;
  const [error, setError] = useState<string | null>(null);

  if (summary === undefined) return <View style={styles.screen} />;
  if (summary === null && !saved) {
    return (
      <Screen topPadding={44} contentStyle={{ gap: 16 }}>
        <BackLink label="Workout" onPress={() => router.back()} />
        <Text variant="body" color={colors.textMuted}>
          No workout in progress.
        </Text>
      </Screen>
    );
  }

  const s = summary!;
  const startedAt = s ? new Date(s.workout.started_at) : new Date();
  const now = new Date();
  const nothingLogged = s ? s.setCount === 0 : false;
  const item = (i: number) => m.enterUp(8, duration.fast, m.delay(staggerDelay(i)));

  async function save() {
    setError(null);
    setFrozen(s);
    try {
      const ok = await finishWorkout(db, s.workout.id);
      if (!ok) throw new Error('Log at least one set to save this workout.');
      setSaved(true);
      setTimeout(() => router.back(), 900);
    } catch (e) {
      setFrozen(null);
      haptic.warning();
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  const delta = s?.previous ? s.volume - s.previous.volume_kg : null;

  return (
    <Screen topPadding={44} bottomInset={32} contentStyle={styles.content}>
      <BackLink label="Back to workout" onPress={() => router.back()} />
      {s ? (
        <>
          <Animated.View entering={item(0)} style={styles.header}>
            <Text variant="eyebrow">Workout complete</Text>
            <Text variant="hero" accessibilityRole="header">
              {s.workout.name}
            </Text>
            <Text variant="meta" tabular>
              {formatShortDate(startedAt)} · {formatTime(startedAt)} – {formatTime(now)}
            </Text>
          </Animated.View>

          <Animated.View entering={item(1)} style={{ gap: 10 }}>
            <View style={styles.stats}>
              <Stat label="Duration" value={formatClock(now.getTime() - startedAt.getTime())} />
              <Stat label="Volume" value={formatVolume(s.volume, unit)} unit={unit} border />
              <Stat label="Sets" value={String(s.setCount)} border />
            </View>
            {delta !== null && s.previous ? (
              <Text tabular style={{ fontSize: 13 }}>
                {delta >= 0 ? '+' : '−'}
                {formatVolume(Math.abs(delta), unit)} {unit}
                <Text variant="meta">
                  {' '}
                  vs. last {s.workout.name} on {formatShortDate(new Date(s.previous.started_at))}
                </Text>
              </Text>
            ) : null}
          </Animated.View>

          {s.records.length > 0 ? (
            <Animated.View entering={item(2)}>
              <Text variant="eyebrow" style={{ marginBottom: 8 }} accessibilityRole="header">
                New records · {s.records.length}
              </Text>
              {s.records.map((r, i) => (
                <View
                  key={r.set_id}
                  style={[styles.recordRow, i === s.records.length - 1 && styles.lastRow]}
                >
                  <PRBadge animate />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyMedium">{r.exercise_name}</Text>
                    <Text variant="caption">{recordLabel(r.kind, r.weightKg, unit)}</Text>
                  </View>
                  <Text tabular style={styles.recordValue}>
                    {formatSet(r.weightKg, r.reps, unit)}
                  </Text>
                </View>
              ))}
            </Animated.View>
          ) : null}

          <Animated.View entering={item(3)}>
            <View style={styles.sectionHead}>
              <Text variant="eyebrow" accessibilityRole="header">
                Exercises
              </Text>
              <TextButton label="Edit sets" muted onPress={() => router.back()} />
            </View>
            {s.exercises.length === 0 ? (
              <Text variant="body" color={colors.textMuted} style={styles.exRow}>
                No sets logged yet.
              </Text>
            ) : null}
            {s.exercises.map((e) => (
              <View key={e.entry.id} style={styles.exRow}>
                <View style={styles.exHead}>
                  <Text variant="bodyMedium">{e.exercise.name}</Text>
                  <Text tabular style={styles.exVol}>
                    {formatVolume(
                      e.sets.reduce((a, x) => a + x.weight_kg * x.reps, 0),
                      unit,
                    )}
                    <Text style={styles.unit}> {unit}</Text>
                  </Text>
                </View>
                <Text variant="caption" tabular>
                  {e.sets.map((x) => formatSet(x.weight_kg, x.reps, unit)).join(' · ')}
                </Text>
              </View>
            ))}
          </Animated.View>

          <Animated.View entering={item(4)} style={styles.note}>
            <Icon name="phone" size={18} color={colors.textMuted} />
            <Text style={styles.noteText}>
              <Text style={{ color: colors.textPrimary }}>Saved on this phone.</Text> It syncs to
              your account when you&apos;re online, or tap Sync now in Profile.
            </Text>
          </Animated.View>
        </>
      ) : null}

      <View style={styles.actions}>
        {nothingLogged ? (
          <Banner
            tone="warning"
            title="Not saved"
            message="Log at least one set to save this workout, or discard it."
          />
        ) : null}
        {error ? <Banner tone="error" title="Not saved" message={error} /> : null}
        <SwipeToConfirm
          label="Swipe to save workout"
          doneLabel="Workout saved"
          accessibilityLabel="Save workout"
          disabled={nothingLogged || saved}
          onConfirm={save}
        />
        {!saved ? (
          <PressableDim
            onPress={() =>
              void save()
                .then(() => haptic.success())
                .catch(() => {})
            }
            disabled={nothingLogged}
            accessibilityLabel="Save workout"
            accessibilityHint="Saves without swiping"
            style={styles.textSave}
          >
            <Text style={[styles.textSaveLabel, nothingLogged && { color: colors.textMuted }]}>
              Save workout
            </Text>
          </PressableDim>
        ) : null}
        {s && !saved ? (
          <MorphConfirm
            label="Discard workout"
            question={
              s.setCount > 0 ? `Delete all ${plural(s.setCount, 'set')}?` : 'Discard this workout?'
            }
            confirmLabel="Discard"
            onConfirm={async () => {
              await deleteWorkout(db, s.workout.id);
              router.back();
            }}
          />
        ) : null}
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
        {unit ? <Text style={styles.unitSmall}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 28, flexGrow: 1 },
  header: { gap: 6, marginTop: -12 },
  stats: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  stat: { flex: 1, paddingVertical: 16, gap: 6 },
  statBorder: { paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: colors.border },
  statValue: { fontFamily: fonts.display600, fontSize: 22 },
  unitSmall: { fontFamily: fonts.display500, fontSize: 13, color: colors.textMuted },
  recordRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  lastRow: { borderBottomWidth: 1, borderBottomColor: colors.border },
  recordValue: { fontFamily: fonts.display600, fontSize: 15 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  exRow: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border, gap: 4 },
  exHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  exVol: { fontFamily: fonts.display600, fontSize: 13 },
  unit: { fontFamily: fonts.display500, color: colors.textMuted },
  note: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
  },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19.5, color: colors.textMuted },
  actions: { marginTop: 'auto', gap: 8 },
  textSave: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textSaveLabel: { fontFamily: fonts.body600, fontSize: 14 },
});
