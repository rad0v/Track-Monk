import { useEffect, useMemo, useRef } from 'react';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import type { LiftSeries } from '@/db/analysis';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, ease, fonts } from '@/theme/tokens';
import { DEFAULT_UNIT, type WeightUnit } from '@/units/units';

import { lineGeometry } from './chartData';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const HEIGHT = 148;
const TOP = 12;
const BOTTOM = 136;
/** Room on the right for the axis labels. */
const LABEL_WIDTH = 34;

/**
 * Estimated 1RM line, drawn directly with SVG so the axis and the line always agree.
 * Moment 18: the line draws left to right (`chart`, `standard`), then the axis labels
 * fade in (`fast`). Moment 17: switching range or lift redraws it faster (`base`).
 * Reduce Motion: the final state appears at once.
 * White line, `border` grid lines, muted labels; the accent is not used for series.
 */
export function LineTrend({
  lift,
  weekCount,
  width,
  unit = DEFAULT_UNIT,
}: {
  lift: LiftSeries;
  weekCount: number;
  width: number;
  unit?: WeightUnit;
}) {
  const m = useMotion();
  const plotWidth = Math.max(0, width - LABEL_WIDTH);
  const g = useMemo(
    () => lineGeometry(lift, weekCount, plotWidth - 6, TOP, BOTTOM, unit),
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

  return (
    <Svg width={width} height={HEIGHT}>
      {g.grid.map((y) => (
        <Line key={y} x1={0} x2={plotWidth} y1={y} y2={y} stroke={colors.border} strokeWidth={1} />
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
    </Svg>
  );
}

export { HEIGHT as LINE_TREND_HEIGHT, LABEL_WIDTH as LINE_TREND_LABEL_WIDTH };
