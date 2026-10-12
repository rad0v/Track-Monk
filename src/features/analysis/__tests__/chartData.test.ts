/**
 * @jest-environment node
 */
import type { LiftSeries, WeekBucket } from '@/db/analysis';

import {
  barChartData,
  barIndexAt,
  describeLift,
  describeWeeks,
  formatKgDelta,
  formatPercent,
  formatTonnes,
  lineGeometry,
  nearestPointIndex,
  weeksAgoLabel,
} from '../chartData';

const lift = (points: [number, number][]): LiftSeries => {
  const e = points.map(([week, e1rm]) => ({ week, e1rm }));
  return {
    exerciseId: 'x',
    name: 'Bench Press',
    shortName: 'Bench',
    points: e,
    firstE1RM: e[0]!.e1rm,
    lastE1RM: e[e.length - 1]!.e1rm,
    deltaKg: e[e.length - 1]!.e1rm - e[0]!.e1rm,
    deltaPct: 0,
    weeksSinceBest: 0,
  };
};

describe('lineGeometry', () => {
  it('places points by week, so a gap is a longer segment and the edges stay empty', () => {
    // 12 weeks across 110 px: 10 px per week. Trained in weeks 2, 4 and 7 at 80, 90 and 105 kg.
    const g = lineGeometry(
      lift([
        [2, 80],
        [4, 90],
        [7, 105],
      ]),
      12,
      110,
      10,
      110,
    );
    // lo = floor(80 − 1) = 79, hi = ceil(105 + 1) = 106, so 27 kg across 100 px.
    expect(g.lo).toBe(79);
    expect(g.hi).toBe(106);
    expect(g.points.map((p) => p.x)).toEqual([20, 40, 70]);
    expect(g.points[0]!.y).toBeCloseTo(110 - (1 / 27) * 100, 6); // 80 kg
    expect(g.points[1]!.y).toBeCloseTo(110 - (11 / 27) * 100, 6); // 90 kg
    expect(g.points[2]!.y).toBeCloseTo(110 - (26 / 27) * 100, 6); // 105 kg
    expect(g.ticks).toEqual(['79', '93', '106']); // mid = round((106 + 79) / 2) = 93
    expect(g.grid).toEqual([110, 60, 10]);
  });

  it('measures the line for the draw-in animation', () => {
    const g = lineGeometry(
      lift([
        [0, 100],
        [3, 100],
      ]),
      4,
      30,
      0,
      10,
    );
    expect(g.points).toHaveLength(2);
    expect(g.length).toBeCloseTo(30, 6); // flat line across the full width
  });

  it('puts the highest week at the top and the lowest near the bottom', () => {
    const g = lineGeometry(
      lift([
        [0, 93.8],
        [1, 94.5],
        [2, 95],
      ]),
      3,
      100,
      12,
      140,
    );
    expect(g.points.map((p) => p.x)).toEqual([0, 50, 100]);
    expect(g.points[2]!.y).toBeLessThan(g.points[0]!.y); // up and to the right
    expect(g.points.every((p) => p.y >= 12 && p.y <= 140)).toBe(true);
  });
});

describe('barChartData', () => {
  const weeks: WeekBucket[] = [4600, 5100, 4100, 5900].map((kg, i) => ({
    startMs: i,
    volumeKg: kg,
    sessions: 3,
  }));

  it('converts to tonnes and leaves headroom', () => {
    const d = barChartData(weeks, 2);
    expect(d.values).toEqual([4.6, 5.1, 4.1, 5.9]);
    expect(d.max).toBeCloseTo(5.9 * 1.08, 6);
    expect(d.currentIndex).toBe(3);
    expect(d.deloadIndex).toBe(2);
  });

  it('does not divide by zero with no volume', () => {
    expect(barChartData([{ startMs: 0, volumeKg: 0, sessions: 0 }], null).max).toBeGreaterThan(0);
  });
});

describe('in pounds', () => {
  it('draws the same line on a pound axis, with pound ticks', () => {
    // 80 to 105 kg is 176.4 to 231.5 lb: lo = floor(176.4 − 1) = 175, hi = ceil(231.5 + 1) = 233.
    const g = lineGeometry(
      lift([
        [2, 80],
        [4, 90],
        [7, 105],
      ]),
      12,
      110,
      10,
      110,
      'lb',
    );
    expect(g.lo).toBe(175);
    expect(g.hi).toBe(233);
    expect(g.ticks).toEqual(['175', '204', '233']);
    expect(g.points.map((p) => p.x)).toEqual([20, 40, 70]); // x does not depend on the unit
  });

  it('converts weekly volume, totals, changes and descriptions', () => {
    const weeks: WeekBucket[] = [4600, 5900].map((kg, i) => ({
      startMs: i,
      volumeKg: kg,
      sessions: 3,
    }));
    expect(barChartData(weeks, null, 'lb').values[1]).toBeCloseTo(13.007, 3); // 5900 kg
    expect(formatTonnes(63104, 'lb')).toBe('139.1');
    expect(formatKgDelta(7.5, 'lb')).toBe('+16.5 lb');
    expect(formatKgDelta(-1, 'lb')).toBe('−2.2 lb');
    expect(describeLift(lift([[0, 80]]), 'lb')).toBe(
      'Bench Press estimated one-rep max in pounds, week 1: 176.4',
    );
    expect(describeWeeks(weeks, 'lb')).toBe(
      'Weekly volume in thousand pounds, week 1: 10.1, week 2: 13.0',
    );
  });
});

describe('formatting', () => {
  it('formats tonnes, percentages and kilogram changes the way the design does', () => {
    expect(formatTonnes(63104)).toBe('63.1');
    expect(formatPercent(8.4)).toBe('+8%');
    expect(formatPercent(-3.2)).toBe('−3%');
    expect(formatPercent(0.2)).toBe('0%');
    expect(formatKgDelta(7.5)).toBe('+7.5 kg');
    expect(formatKgDelta(-1)).toBe('−1 kg');
    expect(formatKgDelta(0)).toBe('0 kg');
  });

  it('describes every point for screen readers', () => {
    expect(
      describeLift(
        lift([
          [0, 80],
          [3, 88.44],
        ]),
      ),
    ).toBe('Bench Press estimated one-rep max in kilograms, week 1: 80.0, week 4: 88.4');
  });
});

describe('inspecting a chart', () => {
  it('picks the line point nearest to the finger', () => {
    const points = [{ x: 10 }, { x: 60 }, { x: 140 }];
    expect(nearestPointIndex(points, 0)).toBe(0);
    expect(nearestPointIndex(points, 34)).toBe(0);
    expect(nearestPointIndex(points, 36)).toBe(1);
    expect(nearestPointIndex(points, 99)).toBe(1);
    expect(nearestPointIndex(points, 101)).toBe(2);
    expect(nearestPointIndex(points, 999)).toBe(2);
    expect(nearestPointIndex([], 5)).toBeNull();
  });

  it('picks the bar under the finger, and the nearer bar from a gap or beyond the ends', () => {
    // 4 bars of 10 with gaps of 6: bar i covers 16i to 16i + 10.
    const at = (x: number) => barIndexAt(x, 10, 6, 4);
    expect(at(0)).toBe(0);
    expect(at(9)).toBe(0);
    expect(at(12)).toBe(0); // in the gap, nearer to bar 0
    expect(at(14)).toBe(1); // in the gap, nearer to bar 1
    expect(at(21)).toBe(1);
    expect(at(53)).toBe(3);
    expect(at(-30)).toBe(0);
    expect(at(500)).toBe(3);
    expect(barIndexAt(10, 10, 6, 0)).toBeNull();
  });

  it('says how long before the end of the range a week is', () => {
    expect(weeksAgoLabel(11, 12)).toBe('This week');
    expect(weeksAgoLabel(10, 12)).toBe('1 wk ago');
    expect(weeksAgoLabel(0, 12)).toBe('11 wk ago');
    expect(weeksAgoLabel(25, 26)).toBe('This week');
  });
});
