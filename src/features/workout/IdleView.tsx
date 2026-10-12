import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LoadingNote } from '@/components/ui/LoadingNote';
import { Screen } from '@/components/ui/Layout';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useDatabase, useLiveQuery } from '@/data/DataProvider';
import { workoutDaysSince } from '@/db/history';
import {
  listCompletedWorkouts,
  repeatWorkout,
  startWorkout,
  type WorkoutSummary,
} from '@/db/workouts';
import {
  dayOfWeekShort,
  durationMinutes,
  formatEyebrowDate,
  formatVolume,
  localDayKey,
  plural,
  startOfWeek,
} from '@/lib/format';
import { haptic } from '@/motion/haptics';
import { useSyncService, useSyncState } from '@/sync/SyncProvider';
import { isInitialLoad } from '@/sync/SyncService';
import { colors, fonts, radius } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { unitWord } from '@/units/units';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** "Workout — idle" from the export. */
export function IdleView() {
  const db = useDatabase();
  const sync = useSyncState();
  const loading = isInitialLoad(sync);
  const syncService = useSyncService();
  const [showAll, setShowAll] = useState(false);
  const [starting, setStarting] = useState(false);
  const today = new Date();
  const weekStart = startOfWeek(today);

  const recent = useLiveQuery(
    (d) => listCompletedWorkouts(d, { limit: showAll ? 50 : 4 }),
    [showAll],
  );
  const days = useLiveQuery(
    (d) => workoutDaysSince(d, weekStart.toISOString()),
    [weekStart.getTime()],
  );
  const last = recent?.[0];

  async function start(fn: () => Promise<string>) {
    if (starting) return;
    setStarting(true);
    try {
      await fn();
      haptic.light(); // moment 1
    } catch (e) {
      Alert.alert("Couldn't start the workout", e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  }

  const doneDays = new Set(days ?? []);
  const week = DAY_LABELS.map((label, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const key = localDayKey(d);
    return { label, done: doneDays.has(key), today: key === localDayKey(today), date: d };
  });
  const sessionsThisWeek = week.filter((d) => d.done).length;

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <Text variant="eyebrow">{formatEyebrowDate(today)}</Text>
        <Text variant="title" accessibilityRole="header">
          Workout
        </Text>
      </View>

      {sync.error ? (
        <Banner
          tone="warning"
          title={sync.error.title}
          message={sync.error.message}
          action={{ label: 'Try again', onPress: () => void syncService.sync('manual') }}
          onDismiss={() => syncService.dismissError()}
        />
      ) : null}
      {sync.readOnly ? (
        <Banner
          tone="info"
          title="Demo account"
          message="Try anything you like. What you log stays on this phone, is not saved to the demo account, and is cleared the next time the app opens."
        />
      ) : null}
      {loading ? (
        <LoadingNote
          title={sync.readOnly ? 'Loading demo data' : 'Loading your workouts'}
          message="Your history is downloading to this phone. It appears here in a moment."
        />
      ) : null}

      <View
        style={styles.section}
        accessibilityLabel={`This week, ${plural(sessionsThisWeek, 'session')}`}
      >
        <View style={styles.rowBetween}>
          <Text variant="meta">This week</Text>
          <Text tabular style={{ fontSize: 13 }}>
            <Text style={{ fontFamily: fonts.display600, fontSize: 13 }}>{sessionsThisWeek}</Text>
            <Text variant="meta">{sessionsThisWeek === 1 ? ' session' : ' sessions'}</Text>
          </Text>
        </View>
        <View style={styles.week}>
          {week.map((d) => (
            <View
              key={d.date.toISOString()}
              style={styles.day}
              accessible
              accessibilityLabel={`${d.date.toDateString()}: ${d.done ? 'trained' : d.today ? 'today' : 'rest'}`}
            >
              <Text style={styles.dayLabel}>{d.label}</Text>
              <View
                style={[
                  styles.dayCell,
                  d.done ? styles.dayDone : d.today ? styles.dayToday : styles.dayRest,
                ]}
              />
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <Button
          label="Start empty workout"
          icon={<Icon name="plus" size={18} color={colors.background} />}
          loading={starting}
          onPress={() => void start(() => startWorkout(db))}
        />
        {last ? (
          <PressableDim
            disabled={starting}
            onPress={() => {
              haptic.light();
              void start(() => repeatWorkout(db, last.id));
            }}
            accessibilityLabel={`Repeat ${last.name}`}
            accessibilityHint={`Last done ${dayOfWeekShort(new Date(last.started_at))}, ${plural(last.exercise_count, 'exercise')}, ${plural(last.set_count, 'set')}`}
            style={styles.repeat}
          >
            <Icon name="repeat" size={18} color={colors.textMuted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyMedium">Repeat {last.name}</Text>
              <Text variant="caption">
                Last done {cap(dayOfWeekShort(new Date(last.started_at)))} ·{' '}
                {plural(last.exercise_count, 'exercise')} · {plural(last.set_count, 'set')}
              </Text>
            </View>
            <Icon name="chevronRight" size={16} color={colors.textMuted} />
          </PressableDim>
        ) : null}
      </View>

      <View>
        <View style={[styles.rowBetween, { paddingBottom: 10 }]}>
          <Text variant="eyebrow" accessibilityRole="header">
            Recent
          </Text>
          {recent && recent.length >= 4 ? (
            <TextButton
              label={showAll ? 'Show less' : 'See all'}
              muted
              onPress={() => setShowAll((v) => !v)}
            />
          ) : null}
        </View>
        {recent && recent.length === 0 && !loading ? (
          <Text variant="body" color={colors.textMuted} style={styles.empty}>
            No workouts yet. Start one above; it&apos;s saved on this phone first, then synced.
          </Text>
        ) : null}
        {(recent ?? []).map((w) => (
          <RecentRow key={w.id} w={w} />
        ))}
      </View>
    </Screen>
  );
}

const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

function RecentRow({ w }: { w: WorkoutSummary }) {
  const { unit } = useUnits();
  const d = new Date(w.started_at);
  const minutes = durationMinutes(w.started_at, w.ended_at);
  const meta = `${plural(w.exercise_count, 'exercise')} · ${plural(w.set_count, 'set')} · ${minutes} min`;
  return (
    <PressableDim
      onPress={() => router.push({ pathname: '/session/[id]', params: { id: w.id } })}
      accessibilityLabel={`${w.name}, ${d.toDateString()}, ${meta}, ${formatVolume(w.volume_kg, unit)} ${unitWord(unit)}`}
      style={styles.recent}
      hitSlop={0}
    >
      <View style={{ width: 52, gap: 1 }}>
        <Text style={styles.dow}>{dayOfWeekShort(d)}</Text>
        <Text tabular style={styles.date}>
          {String(d.getDate()).padStart(2, '0')}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyMedium">{w.name}</Text>
        <Text variant="caption">{meta}</Text>
      </View>
      <Text tabular style={styles.vol}>
        {formatVolume(w.volume_kg, unit)}
        <Text style={styles.volUnit}> {unit}</Text>
      </Text>
    </PressableDim>
  );
}

const styles = StyleSheet.create({
  content: { gap: 28 },
  header: { gap: 4 },
  section: { gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, alignItems: 'center', gap: 8 },
  dayLabel: { fontFamily: fonts.display600, fontSize: 10, color: colors.textMuted },
  dayCell: { width: '100%', height: 36, borderRadius: radius.chip },
  dayDone: { backgroundColor: colors.textPrimary },
  dayToday: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textMuted },
  dayRest: { backgroundColor: colors.surface },
  repeat: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  empty: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  recent: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 8,
  },
  dow: { fontFamily: fonts.display600, fontSize: 10, letterSpacing: 0.6, color: colors.textMuted },
  date: { fontFamily: fonts.display600, fontSize: 17 },
  vol: { fontFamily: fonts.display600, fontSize: 13 },
  volUnit: { fontFamily: fonts.display500, color: colors.textMuted },
});
