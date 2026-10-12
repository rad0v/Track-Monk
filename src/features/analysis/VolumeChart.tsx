import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import type { RangeKey, WeekBucket } from '@/db/analysis';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { volumeUnit, volumeUnitWord } from '@/units/units';

import {
  barChartData,
  barIndexAt,
  describeWeeks,
  formatTonnes,
  START_LABEL,
  weeksAgoLabel,
} from './chartData';
import { useChartInspect } from './useChartInspect';

const HEIGHT = 120;

/**
 * Weekly volume bars (export "Weekly volume"). Moment 18: bars grow from the
 * baseline (`chart`, `standard`) with a 30ms stagger capped at 300ms, and the axis labels
 * fade in after (`fast`). Moment 17: a range change redraws the bars. Meaning is never
 * colour alone: past weeks are muted, this week is white, and the deload week is hollow.
 * Touch: drag along the bars, or tap one, to select that week. It turns white (the others
 * go muted) and the header shows its volume and sessions; tap it again to clear.
 *
 * The bars are plain views, laid out from the measured width. They used to come from a
 * chart library whose bars sat at slightly different positions than the touch maths assumed,
 * so the highlight landed between bars.
 */
export function VolumeChart({
  weeks,
  range,
  deloadWeek,
}: {
  weeks: WeekBucket[];
  range: RangeKey;
  deloadWeek: number | null;
}) {
  const m = useMotion();
  const { unit } = useUnits();
  const [width, setWidth] = useState(0);
  const d = barChartData(weeks, deloadWeek, unit);
  const gap = weeks.length > 12 ? 3 : 6;
  const barWidth = width > 0 ? Math.max(3, (width - gap * (weeks.length - 1)) / weeks.length) : 10;
  const nowTonnes = formatTonnes(weeks[weeks.length - 1]!.volumeKg, unit);

  // The week being inspected. It belongs to one range and unit, so changing either clears it.
  const key = `${range}:${unit}`;
  const [inspected, setInspected] = useState<{ key: string; index: number } | null>(null);
  const selected = inspected?.key === key ? inspected.index : null;
  const week = selected === null ? null : (weeks[selected] ?? null);
  const gesture = useChartInspect({
    pick: (x) => barIndexAt(x, barWidth, gap, weeks.length),
    selected,
    onSelect: (index) => setInspected(index === null ? null : { key, index }),
    testID: 'volume-chart',
  });

  return (
    <View style={styles.section} accessibilityLabel="Weekly volume">
      <View style={styles.rowBetween}>
        <Text variant="eyebrow" accessibilityRole="header">
          Weekly volume
        </Text>
        {week && selected !== null ? (
          <Text
            variant="caption"
            tabular
            color={colors.textPrimary}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${weeksAgoLabel(selected, weeks.length)}: ${formatTonnes(week.volumeKg, unit)} ${volumeUnitWord(unit)}, ${week.sessions} ${week.sessions === 1 ? 'session' : 'sessions'}${selected === d.deloadIndex ? ', deload week' : ''}`}
          >
            {weeksAgoLabel(selected, weeks.length)} · {formatTonnes(week.volumeKg, unit)}{' '}
            {volumeUnit(unit)} · {week.sessions} {week.sessions === 1 ? 'session' : 'sessions'}
            {selected === d.deloadIndex ? ' · deload' : ''}
          </Text>
        ) : (
          <Text variant="caption">{volumeUnitWord(unit)}</Text>
        )}
      </View>
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="image"
          accessibilityLabel={describeWeeks(weeks, unit)}
        >
          {width > 0 ? (
            // Remounted per range and unit, so the bars grow again from the baseline.
            <View key={`${range}-${unit}`} style={[styles.bars, { gap }]}>
              {d.values.map((value, i) => (
                <Bar
                  key={i}
                  index={i}
                  value={value}
                  max={d.max}
                  width={barWidth}
                  fill={
                    i === selected
                      ? 'selected'
                      : i === d.deloadIndex
                        ? 'hollow'
                        : i === d.currentIndex && selected === null
                          ? 'current'
                          : 'past'
                  }
                  outlined={i === d.deloadIndex}
                />
              ))}
            </View>
          ) : (
            <View style={{ height: HEIGHT }} />
          )}
        </View>
      </GestureDetector>
      <Animated.View
        key={range}
        entering={m.fadeIn(duration.fast, duration.chart)}
        style={styles.labels}
      >
        <Text style={styles.axis}>{START_LABEL[range]}</Text>
        {deloadWeek !== null ? <Text style={styles.axis}>Deload · wk {deloadWeek + 1}</Text> : null}
        <Text style={styles.axis}>
          Now {nowTonnes} {volumeUnit(unit)}
        </Text>
      </Animated.View>
    </View>
  );
}

type BarFill = 'past' | 'current' | 'selected' | 'hollow';

/** One bar. It grows from the baseline when it first appears (final height at once with Reduce Motion). */
function Bar({
  index,
  value,
  max,
  width,
  fill,
  outlined,
}: {
  index: number;
  value: number;
  max: number;
  width: number;
  fill: BarFill;
  /** The deload week keeps an outline, so it stays distinguishable when it is selected. */
  outlined: boolean;
}) {
  const m = useMotion();
  const target = Math.round((value / max) * HEIGHT);
  const grown = useSharedValue(m.reduced ? target : 0);
  useEffect(() => {
    grown.value = m.reduced
      ? target
      : withDelay(Math.min(index * 30, 300), m.timing(target, duration.chart));
  }, [target, index, m, grown]);
  const height = useAnimatedStyle(() => ({ height: grown.value }));

  const white = fill === 'current' || fill === 'selected';
  return (
    <View
      testID={`volume-bar-${index}`}
      style={{ width, height: HEIGHT, justifyContent: 'flex-end' }}
    >
      <Animated.View
        testID={`volume-bar-fill-${index}`}
        style={[
          styles.bar,
          {
            backgroundColor: outlined
              ? colors.background
              : white
                ? colors.textPrimary
                : colors.textMuted,
            borderWidth: outlined ? 1.5 : 0,
            borderColor: fill === 'selected' ? colors.textPrimary : colors.textMuted,
          },
          height,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  /** The bars sit on a baseline line, as the chart's x axis. */
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: HEIGHT + 1,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bar: { width: '100%', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axis: {
    fontFamily: fonts.body400,
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
