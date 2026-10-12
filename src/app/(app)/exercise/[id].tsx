import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { BackLink, Screen } from '@/components/ui/Layout';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useLiveQuery } from '@/data/DataProvider';
import type { Database } from '@/db/database';
import { getExercise } from '@/db/exercises';
import { exerciseHistory } from '@/db/history';
import { dayOfWeekShort, formatDayMonth, formatSet, formatWeight } from '@/lib/format';
import { colors, fonts, radius } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { toUnit, unitWord, type WeightUnit } from '@/units/units';

async function load(db: Database, id: string) {
  const [exercise, history] = await Promise.all([getExercise(db, id), exerciseHistory(db, id)]);
  return exercise ? { exercise, history } : null;
}

/** "Exercise history" from the export: past sets for one exercise. */
export default function ExerciseHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { unit } = useUnits();
  const data = useLiveQuery((d) => load(d, id), [id]);
  const [showAll, setShowAll] = useState(false);

  if (data === undefined) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  if (data === null) {
    return (
      <Screen topPadding={44}>
        <BackLink label="Back" onPress={() => router.back()} />
        <Text variant="body" color={colors.textMuted}>
          Exercise not found.
        </Text>
      </Screen>
    );
  }

  const { exercise, history } = data;
  const sessions = history.sessions;
  const trend = sessions.slice(0, 12).reverse();
  const change = trend.length > 1 ? trend[trend.length - 1]!.e1rm - trend[0]!.e1rm : null;
  const visible = showAll ? sessions : sessions.slice(0, 5);

  return (
    <Screen topPadding={44} bottomInset={32} contentStyle={{ gap: 28 }}>
      <BackLink label="Back" onPress={() => router.back()} />
      <View style={{ gap: 6, marginTop: -12 }}>
        <Text variant="eyebrow">
          {exercise.equipment} · {exercise.muscle_group}
        </Text>
        <Text variant="hero" accessibilityRole="header">
          {exercise.name}
        </Text>
      </View>

      <View style={styles.stats}>
        <Stat
          label="Est. 1RM"
          value={
            history.bestE1RM
              ? (Math.round(toUnit(history.bestE1RM, unit) * 10) / 10).toFixed(1)
              : '—'
          }
          unit={history.bestE1RM ? unit : undefined}
        />
        <Stat
          label="Heaviest"
          value={history.heaviest ? formatWeight(history.heaviest, unit) : '—'}
          unit={history.heaviest ? unit : undefined}
          border
        />
        <Stat label="Sessions" value={String(sessions.length)} border />
      </View>

      {sessions.length === 0 ? (
        <Text variant="body" color={colors.textMuted}>
          No sets logged for this exercise yet. Its history fills in as you log it.
        </Text>
      ) : null}

      {trend.length > 1 ? (
        <View style={{ gap: 12 }}>
          <View style={styles.rowBetween}>
            <Text variant="eyebrow">Estimated 1RM · last {trend.length} sessions</Text>
            {change !== null ? (
              <Text
                tabular
                style={{ fontSize: 12, color: change > 0 ? colors.accent : colors.textPrimary }}
              >
                {change > 0 ? '+' : change < 0 ? '−' : ''}
                {formatWeight(Math.abs(Math.round(toUnit(change, unit) * 10) / 10))} {unit}
              </Text>
            ) : null}
          </View>
          <TrendChart values={trend.map((s) => toUnit(s.e1rm, unit))} unit={unit} />
        </View>
      ) : null}

      {sessions.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Text variant="eyebrow">Best weight by reps</Text>
          <View style={styles.repGrid}>
            {history.bestByReps.map((r, i) => (
              <View
                key={r.reps}
                style={[styles.repCell, i > 0 && styles.repBorder]}
                accessible
                accessibilityLabel={`${r.reps} ${r.reps === 1 ? 'rep' : 'reps'}: ${r.weightKg === null ? 'none yet' : `${formatWeight(r.weightKg, unit)} ${unitWord(unit)}`}`}
              >
                <Text style={{ fontSize: 11 }} color={colors.textMuted}>
                  {r.reps} {r.reps === 1 ? 'rep' : 'reps'}
                </Text>
                <Text tabular style={styles.repValue}>
                  {r.weightKg === null ? '—' : formatWeight(r.weightKg, unit)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {sessions.length > 0 ? (
        <View>
          <View
            style={styles.histHead}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text variant="tableHead" style={{ width: 56 }}>
              Date
            </Text>
            <Text variant="tableHead" style={{ flex: 1 }}>
              Sets · {unit} × reps
            </Text>
            <Text variant="tableHead" style={{ width: 52, textAlign: 'right' }}>
              E1RM
            </Text>
          </View>
          {visible.map((s) => {
            const d = new Date(s.started_at);
            return (
              <PressableDim
                key={s.workout_id}
                onPress={() =>
                  router.push({ pathname: '/session/[id]', params: { id: s.workout_id } })
                }
                accessibilityLabel={`${d.toDateString()}: ${s.sets.map((x) => formatSet(x.weightKg, x.reps, unit)).join(', ')}. Estimated one rep max ${toUnit(s.e1rm, unit).toFixed(1)}`}
                style={styles.histRow}
                hitSlop={0}
              >
                <View style={{ width: 56, gap: 1 }}>
                  <Text style={styles.dow}>{dayOfWeekShort(d)}</Text>
                  <Text tabular style={styles.histDate}>
                    {formatDayMonth(d)}
                  </Text>
                </View>
                <Text tabular style={styles.histSets}>
                  {s.sets.map((x) => formatSet(x.weightKg, x.reps, unit)).join(' · ')}
                </Text>
                <Text tabular style={styles.histE1rm}>
                  {toUnit(s.e1rm, unit).toFixed(1)}
                </Text>
              </PressableDim>
            );
          })}
          {sessions.length > 5 ? (
            <PressableDim onPress={() => setShowAll((v) => !v)} style={styles.seeAll}>
              <Text variant="meta">
                {showAll ? 'Show fewer' : `See all ${sessions.length} sessions`}
              </Text>
            </PressableDim>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

/**
 * Small monochrome line chart (section 6 chart rules: white current line, grid in
 * `border`, labeled axes). The full Analysis charts and their motion are phase 6.
 */
function TrendChart({ values, unit }: { values: number[]; unit: WeightUnit }) {
  const [width, setWidth] = useState(0);
  const H = 120;
  const top = 10;
  const bottom = 110;
  const lo = Math.floor(Math.min(...values) - 2);
  const hi = Math.ceil(Math.max(...values) + 2);
  const pts = values.map((v, i) => {
    const x = values.length === 1 ? 0 : (i / (values.length - 1)) * (width - 40);
    const y = bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    return [x, y] as const;
  });
  const last = pts[pts.length - 1];
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Estimated one rep max from ${values[0]!.toFixed(1)} to ${values[values.length - 1]!.toFixed(1)} ${unitWord(unit)}`}
    >
      {width > 0 ? (
        <Svg width={width} height={H}>
          {[top, (top + bottom) / 2, bottom].map((y, i) => (
            <Line
              key={y}
              x1={0}
              x2={width - 40}
              y1={y}
              y2={y}
              stroke={colors.border}
              strokeWidth={1}
            />
          ))}
          {[hi, (hi + lo) / 2, lo].map((v, i) => (
            <SvgText
              key={i}
              x={width - 34}
              y={[top, (top + bottom) / 2, bottom][i]! + 4}
              fill={colors.textMuted}
              fontSize={10}
              fontFamily={fonts.body400}
            >
              {formatWeight(v)}
            </SvgText>
          ))}
          <Polyline
            points={pts.map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke={colors.textPrimary}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {last ? <Circle cx={last[0]} cy={last[1]} r={3.5} fill={colors.textPrimary} /> : null}
        </Svg>
      ) : (
        <View style={{ height: H }} />
      )}
    </View>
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  repGrid: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  repCell: { flex: 1, padding: 12, gap: 4 },
  repBorder: { borderLeftWidth: 1, borderLeftColor: colors.border },
  repValue: { fontFamily: fonts.display600, fontSize: 17 },
  histHead: { flexDirection: 'row', gap: 12, paddingBottom: 8 },
  histRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dow: { fontFamily: fonts.display600, fontSize: 10, letterSpacing: 0.6, color: colors.textMuted },
  histDate: { fontFamily: fonts.display600, fontSize: 14 },
  histSets: { flex: 1, fontSize: 13, lineHeight: 19.5 },
  histE1rm: { width: 52, textAlign: 'right', fontFamily: fonts.display600, fontSize: 14 },
  seeAll: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
