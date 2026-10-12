import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, TextButton } from '@/components/ui/Button';
import { CrossfadeText } from '@/components/ui/CrossfadeText';
import { ExerciseCard } from '@/components/ui/ExerciseCard';
import { Icon } from '@/components/ui/Icon';
import { PRBadge } from '@/components/ui/PRBadge';
import { PressableDim } from '@/components/ui/Pressable';
import { SetRow, SetTableHeader } from '@/components/ui/SetRow';
import { Text } from '@/components/ui/Text';
import { useDatabase, useLiveQuery } from '@/data/DataProvider';
import type { Database } from '@/db/database';
import { personalRecordKind } from '@/db/history';
import { recordLabel } from '@/db/records';
import type { SetRow as SetData, WorkoutDetail } from '@/db/types';
import {
  addSet,
  completeSet,
  deleteSet,
  getWorkoutDetail,
  previousSets,
  removeWorkoutExercise,
  uncompleteSet,
  updateSet,
} from '@/db/workouts';
import { formatClock, formatRest, formatSet, formatVolume, formatWeight } from '@/lib/format';
import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { useSyncState } from '@/sync/SyncProvider';
import { colors, duration, fonts, layout } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { fromUnit, maxWeight, toUnit, unitWord, weightStep } from '@/units/units';

import { Stepper } from './Stepper';

const DEFAULT_REST = 90;

type Entry = WorkoutDetail['exercises'][number];

/** What the Log button acts on: an existing set, or a new set after the last one. */
type Target =
  { kind: 'set'; set: SetData; n: number; entry: Entry } | { kind: 'new'; n: number; entry: Entry };

/** "Workout — logging" from the export. Moment 1: moves in 16px from the right and fades in. */
export function LoggingView({ workoutId }: { workoutId: string }) {
  const db = useDatabase();
  const m = useMotion();
  const insets = useSafeAreaInsets();
  const sync = useSyncState();
  const { unit } = useUnits();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const detail = useLiveQuery((d) => getDetailWithPrevious(d, workoutId), [workoutId]);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [recentSetId, setRecentSetId] = useState<string | null>(null);
  // Logged sets that set a personal record, with the caption to show under them.
  const [prLabels, setPrLabels] = useState<Map<string, string>>(new Map());
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  // Moment 7: the timers update in place, once a second, with no animation.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const exercises = detail?.detail.exercises ?? [];

  // Default to the first exercise with sets left to log.
  const expanded =
    exercises.find((e) => e.entry.id === expandedId) ??
    exercises.find((e) => e.sets.some((s) => !s.completed_at)) ??
    exercises[0];

  const target: Target | null = useMemo(() => {
    if (!expanded) return null;
    const selected = expanded.sets.findIndex((s) => s.id === selectedSetId);
    if (selected >= 0)
      return { kind: 'set', set: expanded.sets[selected]!, n: selected + 1, entry: expanded };
    const next = expanded.sets.findIndex((s) => !s.completed_at);
    if (next >= 0) return { kind: 'set', set: expanded.sets[next]!, n: next + 1, entry: expanded };
    return { kind: 'new', n: expanded.sets.length + 1, entry: expanded };
  }, [expanded, selectedSetId]);

  const lastSet = expanded?.sets[expanded.sets.length - 1];
  const targetKey = target?.kind === 'set' ? target.set.id : `new-${expanded?.entry.id}`;
  const [kg, setKg] = useState(0);
  const [reps, setReps] = useState(8);
  // Load the panel from the target set when the target changes (not on every refresh,
  // so values being adjusted are kept). React's "adjust state on change" pattern.
  const [panelFor, setPanelFor] = useState<string | null>(null);
  if (target && panelFor !== targetKey) {
    const source = target.kind === 'set' ? target.set : lastSet;
    setPanelFor(targetKey);
    setKg(source?.weight_kg ?? 0);
    setReps(source?.reps ?? 8);
  }

  if (!detail) return <View style={styles.screen} />;
  const { workout } = detail.detail;

  const completed = exercises.flatMap((e) => e.sets.filter((s) => s.completed_at));
  const volume = completed.reduce((sum, s) => sum + s.weight_kg * s.reps, 0);
  const position = expanded ? exercises.indexOf(expanded) + 1 : 0;
  const restLeft = restEndsAt ? Math.max(0, Math.round((restEndsAt - now) / 1000)) : 0;
  const editingDone = target?.kind === 'set' && !!target.set.completed_at;

  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      haptic.warning();
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /** Moment 5: a new personal record gets its badge and a Success haptic. */
  async function markRecord(setId: string, exerciseId: string, weightKg: number, setReps: number) {
    const kind = await personalRecordKind(db, exerciseId, weightKg, setReps, workout.started_at);
    if (!kind) return;
    setPrLabels((p) => new Map(p).set(setId, recordLabel(kind, weightKg, unit)));
    haptic.success();
  }

  const logSet = () =>
    act(async () => {
      if (!target) return;
      let id: string;
      if (target.kind === 'new') {
        id = await addSet(db, target.entry.entry.id);
        setRecentSetId(id);
      } else {
        id = target.set.id;
      }
      if (editingDone) {
        await updateSet(db, id, { weightKg: kg, reps });
      } else {
        await completeSet(db, id, { weightKg: kg, reps });
        await markRecord(id, target.entry.exercise.id, kg, reps);
        setRestEndsAt(Date.now() + DEFAULT_REST * 1000);
      }
      setSelectedSetId(null);
    });

  const toggleSet = (s: SetData) =>
    act(async () => {
      if (s.completed_at) {
        await uncompleteSet(db, s.id);
        setPrLabels((p) => {
          const next = new Map(p);
          next.delete(s.id);
          return next;
        });
        setSelectedSetId(s.id);
      } else {
        haptic.medium(); // moment 2
        const isTarget = target?.kind === 'set' && target.set.id === s.id;
        const values = isTarget ? { weightKg: kg, reps } : { weightKg: s.weight_kg, reps: s.reps };
        await completeSet(db, s.id, values);
        const owner = exercises.find((e) => e.sets.some((x) => x.id === s.id));
        if (owner) await markRecord(s.id, owner.exercise.id, values.weightKg, values.reps);
        setSelectedSetId(null);
      }
    });

  const exerciseOptions = (e: Entry) =>
    Alert.alert(e.exercise.name, undefined, [
      {
        text: 'Add set',
        onPress: () =>
          void act(async () => {
            setRecentSetId(await addSet(db, e.entry.id));
          }),
      },
      {
        text: 'Exercise history',
        onPress: () => router.push({ pathname: '/exercise/[id]', params: { id: e.exercise.id } }),
      },
      {
        text: 'Remove exercise',
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Remove ${e.exercise.name}?`, 'Its sets in this workout are deleted.', [
            { text: 'Keep', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: () => {
                haptic.warning();
                void act(() => removeWorkoutExercise(db, e.entry.id));
              },
            },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const logLabel = target
    ? `${editingDone ? 'Update' : 'Log'} set ${target.n} · ${formatWeight(kg, unit)} ${unit} × ${reps}`
    : 'Log set';

  // Portrait: the panel stays at the bottom. Landscape has too little height for that, so
  // it scrolls with the list instead of covering it.
  const panel = target ? (
    <View style={styles.panel} accessibilityLabel="Log next set">
      <View style={styles.restRow}>
        <Text variant="eyebrow">Rest</Text>
        <Text tabular style={styles.rest} accessibilityLabel={`Rest ${formatRest(restLeft)}`}>
          {formatRest(restLeft)}
        </Text>
        <PressableDim
          onPress={() => setRestEndsAt((r) => (r ? Math.max(Date.now(), r - 15_000) : null))}
          accessibilityLabel="Rest 15 seconds less"
          style={styles.restBtn}
        >
          <Text style={styles.restBtnLabel}>−15s</Text>
        </PressableDim>
        <PressableDim
          onPress={() => setRestEndsAt((r) => Math.max(r ?? Date.now(), Date.now()) + 15_000)}
          accessibilityLabel="Rest 15 seconds more"
          style={styles.restBtn}
        >
          <Text style={styles.restBtnLabel}>+15s</Text>
        </PressableDim>
      </View>
      <View style={styles.steppers}>
        <Stepper
          label={`Weight · ${unit}`}
          unitLabel={`weight in ${unitWord(unit)}`}
          value={toUnit(kg, unit)}
          step={weightStep(unit)}
          decimals
          max={maxWeight(unit)}
          onChange={(v) => setKg(fromUnit(v, unit))}
        />
        <Stepper
          label="Reps"
          unitLabel="reps"
          value={reps}
          step={1}
          decimals={false}
          max={999}
          onChange={setReps}
        />
      </View>
      <Button
        label={logLabel}
        haptics="medium"
        onPress={() => void logSet()}
        disabled={busy}
        crossfade
      />
      {selectedSetId && target.kind === 'set' ? (
        <View style={styles.editRow}>
          <TextButton label="Cancel edit" muted onPress={() => setSelectedSetId(null)} />
          <TextButton
            label={`Delete set ${target.n}`}
            destructive
            onPress={() =>
              void act(async () => {
                haptic.warning();
                await deleteSet(db, target.set.id);
                setSelectedSetId(null);
              })
            }
          />
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Animated.View entering={m.enterFromRight(duration.base)} style={styles.flex}>
        <View style={[styles.header, { paddingTop: insets.top + layout.topPadding - 20 }]}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text
                variant="eyebrow"
                tabular
                accessibilityLabel={`Session time ${formatClock(now - Date.parse(workout.started_at))}`}
              >
                Session · {formatClock(now - Date.parse(workout.started_at))}
              </Text>
              <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
                {workout.name}
              </Text>
            </View>
            <Button
              label="Finish"
              size="compact"
              onPress={() => router.push('/finish')}
              accessibilityHint="Review and save this workout"
            />
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" tabular style={{ flexShrink: 1 }}>
              {exercises.length > 0 ? `${position} of ${exercises.length} exercises · ` : ''}
              {completed.length} sets · {formatVolume(volume, unit)} {unit}
            </Text>
            <SyncDot pending={sync.pending} online={sync.online} />
          </View>
        </View>

        <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled">
          {exercises.length === 0 ? (
            <View style={styles.emptyState}>
              <Text variant="heading">Add your first exercise.</Text>
              <Text variant="body" color={colors.textMuted}>
                Pick from the list or create your own. Every set is saved on this phone as you log
                it.
              </Text>
            </View>
          ) : null}
          {exercises.map((e, i) => {
            const isOpen = e === expanded;
            const done = e.sets.filter((s) => s.completed_at).length;
            const prev = detail.previous.get(e.exercise.id);
            return (
              <ExerciseCard
                key={e.entry.id}
                index={i}
                name={e.exercise.name}
                meta={`${e.exercise.equipment}${prev ? ` · Last time ${prev.map((p) => formatSet(p.weightKg, p.reps, unit)).join(', ')}` : ''}`}
                done={done}
                total={e.sets.length}
                expanded={isOpen}
                onToggleExpand={() => {
                  setExpandedId(isOpen ? null : e.entry.id);
                  setSelectedSetId(null);
                }}
                onOptions={() => exerciseOptions(e)}
              >
                <SetTableHeader unit={unit} />
                {e.sets.map((s, j) => {
                  const isTarget = target?.kind === 'set' && target.set.id === s.id;
                  const p = prev?.[j];
                  return (
                    <View key={s.id}>
                      <SetRow
                        n={j + 1}
                        previous={p ? formatSet(p.weightKg, p.reps, unit) : null}
                        weight={formatWeight(isTarget ? kg : s.weight_kg, unit)}
                        reps={String(isTarget ? reps : s.reps)}
                        unit={unit}
                        state={isTarget ? 'current' : s.completed_at ? 'done' : 'planned'}
                        onPress={() => setSelectedSetId(s.id)}
                        onToggle={() => void toggleSet(s)}
                        animateIn={s.id === recentSetId}
                      />
                      {prLabels.has(s.id) ? (
                        <View style={styles.prRow}>
                          <PRBadge animate />
                          <Text variant="caption">{prLabels.get(s.id)}</Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                <PressableDim
                  onPress={() =>
                    void act(async () => {
                      setRecentSetId(await addSet(db, e.entry.id));
                    })
                  }
                  accessibilityLabel={`Add a set to ${e.exercise.name}`}
                  style={styles.addSet}
                >
                  <Text style={styles.addSetLabel}>+ Add set</Text>
                </PressableDim>
              </ExerciseCard>
            );
          })}
          <Button
            label="Add exercise"
            variant="outline"
            size="medium"
            icon={<Icon name="plus" size={16} />}
            onPress={() => router.push({ pathname: '/add-exercise', params: { workoutId } })}
            style={styles.addExercise}
          />
          {landscape ? panel : null}
        </ScrollView>

        {landscape ? null : panel}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

/** Moment 23 / 26: "N on device" crossfades; an offline note fades in and out. */
function SyncDot({ pending, online }: { pending: number; online: boolean }) {
  const m = useMotion();
  return (
    <View
      style={styles.syncDot}
      accessible
      accessibilityLabel={`${pending} records on this phone${online ? '' : ', offline'}`}
    >
      {!online ? (
        <Animated.View
          entering={m.fadeIn(duration.base)}
          exiting={m.fadeOut(duration.fast)}
          style={styles.offline}
        >
          <Icon name="offline" size={14} color={colors.textMuted} />
          <Text variant="caption">Offline ·</Text>
        </Animated.View>
      ) : null}
      <View style={styles.dot} />
      <CrossfadeText variant="caption" tabular>{`${pending} on device`}</CrossfadeText>
    </View>
  );
}

/** The workout plus each exercise's previous sets (for the PREVIOUS column). */
async function getDetailWithPrevious(db: Database, workoutId: string) {
  const detail = await getWorkoutDetail(db, workoutId);
  if (!detail) return null;
  const previous = new Map<string, { weightKg: number; reps: number }[]>();
  for (const e of detail.exercises) {
    const p = await previousSets(db, e.exercise.id, workoutId);
    if (p) previous.set(e.exercise.id, p.sets);
  }
  return { detail, previous };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  title: { fontFamily: fonts.display600, fontSize: 22, letterSpacing: -0.22 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  syncDot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textMuted },
  emptyState: { padding: 20, gap: 8 },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  addSet: { marginTop: 4, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  addSetLabel: { fontFamily: fonts.body500, fontSize: 13, color: colors.textMuted },
  addExercise: { marginHorizontal: 20, marginTop: 16, marginBottom: 24 },
  panel: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 12,
  },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rest: { flex: 1, fontFamily: fonts.display600, fontSize: 20 },
  restBtn: {
    minHeight: 36,
    minWidth: 52,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restBtnLabel: { fontFamily: fonts.body500, fontSize: 13 },
  steppers: { flexDirection: 'row', gap: 10 },
  editRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
