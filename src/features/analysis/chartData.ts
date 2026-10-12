import type { LiftSeries, RangeKey, WeekBucket } from '@/db/analysis';
import { formatWeight } from '@/lib/format';
import { toUnit, unitWord, volumeUnitWord, type WeightUnit } from '@/units/units';

/**
 * Chart inputs derived from the analysis view. Kept free of React so it can be
 * tested; the chart components only draw what this returns.
 */

export type LineGeometry = {
  lo: number;
  hi: number;
  /** Axis labels, bottom to top. */
  ticks: [string, string, string];
  /** Y positions of the bottom, middle and top grid lines. */
  grid: [number, number, number];
  /** One point per week the lift was trained, placed by week so gaps stay gaps. */
  points: { x: number; y: number }[];
  /** Length of the line, for the draw-in animation. */
  length: number;
};

/**
 * Where to draw the estimated 1RM line. x is proportional to the week, so weeks the
 * lift wasn't trained are simply a longer straight segment; y runs from `bottom` (the
 * axis minimum) to `top` (the axis maximum), both with one unit (a kilogram or a pound)
 * of headroom. `lo`, `hi` and the tick labels are in `unit`.
 */
export function lineGeometry(
  series: LiftSeries,
  weekCount: number,
  plotWidth: number,
  top: number,
  bottom: number,
  unit: WeightUnit = 'kg',
): LineGeometry {
  const all = series.points.map((p) => toUnit(p.e1rm, unit));
  const lo = Math.floor(Math.min(...all) - 1);
  const hi = Math.ceil(Math.max(...all) + 1);
  const x = (week: number) => (weekCount > 1 ? (week / (weekCount - 1)) * plotWidth : 0);
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const points = series.points.map((p) => ({ x: x(p.week), y: y(toUnit(p.e1rm, unit)) }));
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  return {
    lo,
    hi,
    ticks: [formatWeight(lo), formatWeight(Math.round((hi + lo) / 2)), formatWeight(hi)],
    grid: [bottom, (top + bottom) / 2, top],
    points,
    length,
  };
}

/** Index of the point nearest to `x` horizontally, or null when there are no points. */
export function nearestPointIndex(points: { x: number }[], x: number): number | null {
  if (points.length === 0) return null;
  let best = 0;
  for (let i = 1; i < points.length; i++) {
    if (Math.abs(points[i]!.x - x) < Math.abs(points[best]!.x - x)) best = i;
  }
  return best;
}

/**
 * The bar under horizontal position `x`. Bars start at the left edge with `gap` between
 * them; a touch in a gap or past either end goes to the nearest bar.
 */
export function barIndexAt(x: number, barWidth: number, gap: number, count: number): number | null {
  if (count <= 0) return null;
  const nearest = Math.round((x - barWidth / 2) / (barWidth + gap));
  return Math.min(count - 1, Math.max(0, nearest));
}

/** How long before the end of the range a week is: "This week", "1 wk ago", "12 wk ago". */
export function weeksAgoLabel(week: number, weekCount: number): string {
  const ago = weekCount - 1 - week;
  return ago <= 0 ? 'This week' : `${ago} wk ago`;
}

export type BarChartData = {
  /** Tonnes (or thousands of pounds) per week. */
  values: number[];
  max: number;
  /** The last, unfinished week is drawn in white; the deload week hollow. */
  currentIndex: number;
  deloadIndex: number | null;
};

export function barChartData(
  weeks: WeekBucket[],
  deloadWeek: number | null,
  unit: WeightUnit = 'kg',
): BarChartData {
  const values = weeks.map((w) => toUnit(w.volumeKg, unit) / 1000);
  return {
    values,
    max: Math.max(...values, 0.1) * 1.08,
    currentIndex: weeks.length - 1,
    deloadIndex: deloadWeek,
  };
}

export const START_LABEL: Record<RangeKey, string> = {
  '4W': '4 wk ago',
  '12W': '12 wk ago',
  '6M': '6 mo ago',
};

export const RANGE_TITLE: Record<RangeKey, string> = {
  '4W': 'Last 4 weeks',
  '12W': 'Last 12 weeks',
  '6M': 'Last 6 months',
};

export const PRIOR_LABEL: Record<RangeKey, string> = {
  '4W': 'prior 4 wk',
  '12W': 'prior 12 wk',
  '6M': 'prior 6 mo',
};

/** 63.1 for 63,104 kg (tonnes), or 139.1 for the same volume in thousands of pounds. */
export const formatTonnes = (kg: number, unit: WeightUnit = 'kg') =>
  (toUnit(kg, unit) / 1000).toFixed(1);

/** "+8%", "−3%", "0%". */
export function formatPercent(pct: number): string {
  const rounded = Math.round(pct);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
}

/** "+7.5 kg", "−1 kg"; the change is given in kilograms and shown in `unit`. */
export function formatKgDelta(kg: number, unit: WeightUnit = 'kg'): string {
  const rounded = Math.round(toUnit(kg, unit) * 10) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatWeight(Math.abs(rounded))} ${unit}`;
}

/** Text for screen readers: every value in the chart, so none depends on the picture. */
export function describeLift(series: LiftSeries, unit: WeightUnit = 'kg'): string {
  const values = series.points.map(
    (p) => `week ${p.week + 1}: ${(Math.round(toUnit(p.e1rm, unit) * 10) / 10).toFixed(1)}`,
  );
  return `${series.name} estimated one-rep max in ${unitWord(unit)}, ${values.join(', ')}`;
}

export function describeWeeks(weeks: WeekBucket[], unit: WeightUnit = 'kg'): string {
  const values = weeks.map(
    (w, i) => `week ${i + 1}: ${(toUnit(w.volumeKg, unit) / 1000).toFixed(1)}`,
  );
  return `Weekly volume in ${volumeUnitWord(unit)}, ${values.join(', ')}`;
}
