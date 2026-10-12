import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { LiftSeries, RangeKey } from '@/db/analysis';
import { formatWeight } from '@/lib/format';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { unitWord } from '@/units/units';

import { LineTrend, LINE_TREND_HEIGHT, LINE_TREND_LABEL_WIDTH } from './LineTrend';
import {
  describeLift,
  formatKgDelta,
  formatPercent,
  START_LABEL,
  weeksAgoLabel,
} from './chartData';

/**
 * Estimated 1RM trend (export "Strength trend"). Moment 18: the line draws left to
 * right (`chart`, `standard`) and the axis labels fade in after it (`fast`).
 * Moment 17: switching range redraws from the current values (`base`, `standard`).
 * Reduce Motion: the chart appears in its final state without drawing.
 * The line is white; grid lines use `border`; the accent is not used for series.
 */
export function StrengthChart({
  lifts,
  range,
  weekCount,
}: {
  lifts: LiftSeries[];
  range: RangeKey;
  weekCount: number;
}) {
  const m = useMotion();
  const { unit } = useUnits();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const lift = lifts.find((l) => l.exerciseId === selectedId) ?? lifts[0];

  // The week being inspected. It belongs to one lift, range and unit, so changing any of
  // them clears it (the stored key no longer matches).
  const key = `${lift?.exerciseId}:${range}:${unit}`;
  const [inspected, setInspected] = useState<{ key: string; index: number } | null>(null);
  const selected = inspected?.key === key ? inspected.index : null;
  const point = lift && selected !== null ? (lift.points[selected] ?? null) : null;
  const before = lift && selected !== null && selected > 0 ? lift.points[selected - 1] : null;
  const e1rm = (kg: number) => formatWeight(Math.round(kg * 10) / 10, unit);

  return (
    <View style={styles.section} accessibilityLabel="Strength trend">
      <View style={{ gap: 4 }}>
        <Text variant="eyebrow" accessibilityRole="header">
          Estimated 1RM
        </Text>
        <Text variant="caption">Epley formula, best set per week</Text>
      </View>

      {lifts.length === 0 ? (
        <Text variant="body" color={colors.textMuted}>
          Log a lift in two different weeks to see its trend here.
        </Text>
      ) : (
        <>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Lift">
            {lifts.map((l) => (
              <Chip
                key={l.exerciseId}
                label={l.shortName}
                active={l.exerciseId === lift?.exerciseId}
                onPress={() => setSelectedId(l.exerciseId)}
              />
            ))}
          </View>

          {lift ? (
            <>
              <View
                style={styles.value}
                accessible
                accessibilityLiveRegion="polite"
                accessibilityLabel={
                  point
                    ? `${lift.name}, ${weeksAgoLabel(point.week, weekCount)}: ${e1rm(point.e1rm)} ${unitWord(unit)}${before ? `, ${formatKgDelta(point.e1rm - before.e1rm, unit)} from the week before` : ''}`
                    : `${lift.name}: ${e1rm(lift.lastE1RM)} ${unitWord(unit)}, ${formatKgDelta(lift.deltaKg, unit)}, ${formatPercent(lift.deltaPct)} over this period`
                }
              >
                <Text tabular style={styles.big}>
                  {e1rm(point ? point.e1rm : lift.lastE1RM)}
                  <Text style={styles.bigUnit}> {unit}</Text>
                </Text>
                {point ? (
                  <View style={styles.delta}>
                    <Text tabular style={{ fontSize: 13 }}>
                      {weeksAgoLabel(point.week, weekCount)}
                      {before
                        ? ` · ${formatKgDelta(point.e1rm - before.e1rm, unit)} vs before`
                        : ''}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.delta}>
                    {Math.round(lift.deltaKg * 10) !== 0 ? (
                      <Icon
                        name={lift.deltaKg > 0 ? 'arrowUp' : 'arrowDown'}
                        size={14}
                        color={lift.deltaKg > 0 ? colors.accent : colors.textPrimary}
                      />
                    ) : null}
                    <Text tabular style={{ fontSize: 13 }}>
                      {formatKgDelta(lift.deltaKg, unit)} · {formatPercent(lift.deltaPct)}
                    </Text>
                  </View>
                )}
              </View>

              <View
                onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
                accessible
                accessibilityRole="image"
                accessibilityLabel={describeLift(lift, unit)}
              >
                {width > 0 ? (
                  <LineTrend
                    lift={lift}
                    weekCount={weekCount}
                    width={width}
                    unit={unit}
                    selected={selected}
                    onSelect={(index) => setInspected(index === null ? null : { key, index })}
                  />
                ) : (
                  <View style={{ height: LINE_TREND_HEIGHT }} />
                )}
                <Animated.View
                  key={`${range}-${lift.exerciseId}`}
                  entering={m.fadeIn(duration.fast, duration.chart)}
                  style={styles.xLabels}
                >
                  <Text style={styles.axis}>{START_LABEL[range]}</Text>
                  <Text style={styles.axis}>Now</Text>
                </Animated.View>
              </View>
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  // An explicit line height: on Android the default box is too short for this font at large sizes
  // and the bottom of the digits and the unit is cut off.
  big: { fontFamily: fonts.display600, fontSize: 36, lineHeight: 46, letterSpacing: -0.72 },
  bigUnit: { fontFamily: fonts.display500, fontSize: 15, color: colors.textMuted },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  xLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingRight: LINE_TREND_LABEL_WIDTH,
  },
  axis: { fontFamily: fonts.display500, fontSize: 10, color: colors.textMuted },
  yText: { fontFamily: fonts.display500, fontSize: 10, color: colors.textMuted },
});
