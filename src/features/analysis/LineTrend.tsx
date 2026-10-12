import { useEffect, useMemo, useRef } from 'react';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import type { LiftSeries } from '@/db/analysis';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, ease, fonts } from '@/theme/tokens';
import { DEFAULT_UNIT, type WeightUnit } from '@/units/units';

import { lineGeometry, nearestPointIndex } from './chartData';
import { useChartInspect } from './useChartInspect';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const HEIGHT = 148;
const TOP = 12;
const BOTTOM = 136;
/** Room on the right for the axis labels. */
const LABEL_WIDTH = 34;
/** Space at each end of the line, so a dot on the first or last week is not cut off. */
const PAD = 6;

/**
 * Estimated 1RM line, drawn directly with SVG so the axis and the line always agree.
 * Moment 18: the line draws left to right (`chart`, `standard`), then the axis labels
 * fade in (`fast`). Moment 17: switching range or lift redraws it faster (`base`).
 * Reduce Motion: the final state appears at once.
 * Touch: drag a finger along the line, or tap a week, to select it. The selected week gets a
 * guide line and a filled dot; the caller shows its value (see StrengthChart).
 * White line, `border` grid lines, muted labels; the accent is not used for series.
 */
export function LineTrend({
  lift,
  weekCount,
  width,
  unit = DEFAULT_UNIT,
  selected = null,
  onSelect,
}: {
  lift: LiftSeries;
  weekCount: number;
  width: number;
  unit?: WeightUnit;
  /** Index into `lift.points` of the week being inspected. */
  selected?: number | null;
  onSelect?: (index: number | null) => void;
}) {
  const m = useMotion();
  const plotWidth = Math.max(0, width - LABEL_WIDTH);
  const g = useMemo(
    () => lineGeometry(lift, weekCount, plotWidth - 2 * PAD, TOP, BOTTOM, unit),
    [lift, weekCount, plotWidth, unit],
  );
  const draw = useSharedValue(m.reduced ? 1 : 0);
  const labels = useSharedValue(m.reduced ? 1 : 0);
  const first = useRef(true);

  // Redraw whenever the line itself changes (a different lift or range).
  const signature = `${lift.exerciseId}:${weekCount}:${unit}:${g.length.toFixed(2)}`;
  useEffect(() => {
    const ms = first.current ? duration.chart : duration.base;
    first.current = false;
    if (m.reduced) {
      draw.value = 1;
      labels.value = 1;
      return;
    }
    draw.value = 0;
    labels.value = 0;
    draw.value = withTiming(1, { duration: ms, easing: ease.standard });
    labels.value = withDelay(ms, withTiming(1, { duration: duration.fast }));
    // `signature` stands for the geometry; the shared values are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, m.reduced]);

  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: g.length * (1 - draw.value),
  }));
  const dotProps = useAnimatedProps(() => ({ opacity: draw.value >= 0.98 ? 1 : 0 }));
  const labelProps = useAnimatedProps(() => ({ opacity: labels.value }));

  const d = g.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const last = g.points[g.points.length - 1]!;
  const picked = selected === null ? null : (g.points[selected] ?? null);

  const gesture = useChartInspect({
    pick: (x) => nearestPointIndex(g.points, x - PAD),
    selected,
    onSelect: (i) => onSelect?.(i),
    testID: 'strength-chart',
  });

  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false}>
        <Svg width={width} height={HEIGHT}>
          {g.grid.map((y) => (
            <Line
              key={y}
              x1={0}
              x2={plotWidth}
              y1={y}
              y2={y}
              stroke={colors.border}
              strokeWidth={1}
            />
          ))}
          <AnimatedG animatedProps={labelProps}>
            {g.grid.map((y, i) => (
              <SvgText
                key={y}
                x={width}
                y={y - 4}
                textAnchor="end"
                fill={colors.textMuted}
                fontSize={10}
                fontFamily={fonts.display500}
              >
                {g.ticks[i]}
              </SvgText>
            ))}
          </AnimatedG>
          <G transform={`translate(${PAD} 0)`}>
            <AnimatedPath
              d={d}
              fill="none"
              stroke={colors.textPrimary}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={[g.length, g.length]}
              animatedProps={lineProps}
            />
            <AnimatedCircle
              cx={last.x}
              cy={last.y}
              r={4}
              fill={colors.background}
              stroke={colors.textPrimary}
              strokeWidth={2}
              animatedProps={dotProps}
            />
            {picked ? (
              <>
                <Line
                  x1={picked.x}
                  x2={picked.x}
                  y1={TOP}
                  y2={BOTTOM}
                  stroke={colors.textMuted}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <Circle
                  cx={picked.x}
                  cy={picked.y}
                  r={5.5}
                  fill={colors.textPrimary}
                  stroke={colors.background}
                  strokeWidth={2}
                />
              </>
            ) : null}
          </G>
        </Svg>
      </View>
    </GestureDetector>
  );
}

export { HEIGHT as LINE_TREND_HEIGHT, LABEL_WIDTH as LINE_TREND_LABEL_WIDTH };
