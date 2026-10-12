import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { BarChart } from 'react-native-gifted-charts';

import { Text } from '@/components/ui/Text';
import type { RangeKey, WeekBucket } from '@/db/analysis';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { volumeUnit, volumeUnitWord } from '@/units/units';

import { barChartData, describeWeeks, formatTonnes, START_LABEL } from './chartData';

const HEIGHT = 120;

/**
 * Weekly volume bars (export "Weekly volume"). Moment 18: bars grow from the
 * baseline (`chart`, `standard`) and the axis labels fade in after (`fast`).
 * Moment 17: a range change redraws the bars. Meaning is never colour alone:
 * past weeks are muted, this week is white, and the deload week is hollow.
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

  const data = d.values.map((value, i) => {
    const current = i === d.currentIndex;
    const deload = i === d.deloadIndex;
    return {
      value,
      frontColor: deload ? colors.background : current ? colors.textPrimary : colors.textMuted,
      barBorderWidth: deload ? 1.5 : 0,
      barBorderColor: colors.textMuted,
      barBorderTopLeftRadius: 2,
      barBorderTopRightRadius: 2,
    };
  });

  return (
    <View style={styles.section} accessibilityLabel="Weekly volume">
      <View style={styles.rowBetween}>
        <Text variant="eyebrow" accessibilityRole="header">
          Weekly volume
        </Text>
        <Text variant="caption">{volumeUnitWord(unit)}</Text>
      </View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={describeWeeks(weeks, unit)}
      >
        {width > 0 ? (
          <BarChart
            key={`${range}-${unit}`}
            data={data}
            width={width}
            height={HEIGHT}
            maxValue={d.max}
            barWidth={barWidth}
            spacing={gap}
            initialSpacing={0}
            endSpacing={0}
            noOfSections={1}
            hideRules
            hideYAxisText
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={colors.border}
            disableScroll
            disablePress
            backgroundColor={colors.background}
            isAnimated={!m.reduced}
            animationDuration={duration.chart}
          />
        ) : (
          <View style={{ height: HEIGHT }} />
        )}
      </View>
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

const styles = StyleSheet.create({
  section: { gap: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axis: {
    fontFamily: fonts.body400,
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
