import { fireEvent, render, screen } from '@testing-library/react-native';
import { act } from 'react';
import { StyleSheet } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import type { LiftSeries, WeekBucket } from '@/db/analysis';
import { colors } from '@/theme/tokens';
import { UnitsContext } from '@/units/useUnits';

import { StrengthChart } from '../StrengthChart';
import { VolumeChart } from '../VolumeChart';

jest.mock('@/motion/haptics', () => ({
  haptic: { selection: jest.fn(), light: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));

const weeks: WeekBucket[] = [4600, 5100, 4100, 5900].map((kg, i) => ({
  startMs: i,
  volumeKg: kg,
  sessions: 3,
}));
weeks[2]!.sessions = 1;

/** Without a measured width the chart uses 10px bars and 6px gaps: bar i starts at 16 × i. */
const barCenter = (i: number) => i * 16 + 5;

const tapAt = async (testID: string, x: number) => {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(testID), [
      { state: State.BEGAN, x },
      { state: State.ACTIVE, x },
      { state: State.END, x },
    ]);
  });
};

const dragTo = async (testID: string, xs: number[]) => {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(testID), [
      { state: State.BEGAN, x: xs[0], translationX: 0, translationY: 0 },
      { state: State.ACTIVE, x: xs[0], translationX: 12, translationY: 0 },
      ...xs.slice(1).map((x) => ({ state: State.ACTIVE, x, translationX: 12, translationY: 0 })),
      { state: State.END, x: xs[xs.length - 1], translationX: 12, translationY: 0 },
    ]);
  });
};

describe('weekly volume chart', () => {
  const setup = () => render(<VolumeChart weeks={weeks} range="4W" deloadWeek={2} />);

  it('shows the unit until a bar is selected', async () => {
    await setup();
    expect(screen.getByText('tonnes')).toBeTruthy();
  });

  it('tapping a bar shows that week with its volume and sessions', async () => {
    await setup();
    await tapAt('volume-chart-tap', barCenter(1));
    expect(screen.getByText(/2 wk ago · 5\.1 t · 3 sessions/)).toBeTruthy();
    expect(screen.queryByText('tonnes')).toBeNull();
  });

  it('says when the selected week is the deload week, and counts one session singly', async () => {
    await setup();
    await tapAt('volume-chart-tap', barCenter(2));
    expect(screen.getByText(/1 wk ago · 4\.1 t · 1 session · deload/)).toBeTruthy();
  });

  it('tapping the selected bar again clears it', async () => {
    await setup();
    await tapAt('volume-chart-tap', barCenter(3));
    expect(screen.getByText(/This week · 5\.9 t/)).toBeTruthy();
    await tapAt('volume-chart-tap', barCenter(3));
    expect(screen.getByText('tonnes')).toBeTruthy();
  });

  it('dragging along the bars follows the finger, and the last bar stays selected', async () => {
    await setup();
    await dragTo('volume-chart-pan', [barCenter(0), barCenter(1), barCenter(3)]);
    expect(screen.getByText(/This week · 5\.9 t · 3 sessions/)).toBeTruthy();
  });

  it('shows pounds when that is the unit', async () => {
    await render(
      <UnitsContext.Provider value={{ unit: 'lb', setUnit: async () => {} }}>
        <VolumeChart weeks={weeks} range="4W" deloadWeek={null} />
      </UnitsContext.Provider>,
    );
    await tapAt('volume-chart-tap', barCenter(1));
    expect(screen.getByText(/2 wk ago · 11\.2 klb · 3 sessions/)).toBeTruthy(); // 5.1 t
  });
});

describe('strength chart', () => {
  const lift: LiftSeries = {
    exerciseId: 'squat',
    name: 'Back Squat',
    shortName: 'Squat',
    points: [
      { week: 0, e1rm: 100 },
      { week: 4, e1rm: 110 },
      { week: 8, e1rm: 112.5 },
    ],
    firstE1RM: 100,
    lastE1RM: 112.5,
    deltaKg: 12.5,
    deltaPct: 12.5,
    weeksSinceBest: 0,
  };

  // The chart only draws once it has been measured; give it a width.
  const setup = async () => {
    await render(<StrengthChart lifts={[lift]} range="12W" weekCount={9} />);
    await act(async () => {
      fireEvent(screen.getByLabelText(/^Back Squat estimated one-rep max/), 'layout', {
        nativeEvent: { layout: { width: 334, height: 148, x: 0, y: 0 } },
      });
    });
  };

  it('shows the period change until a week is selected, then that week', async () => {
    await setup();
    expect(screen.getByText('112.5 kg')).toBeTruthy();
    expect(screen.getByText(/\+12\.5 kg · \+13%/)).toBeTruthy();

    // 9 weeks over the plot (334 − 34 label − 6): week 4 is the middle of the line.
    await tapAt('strength-chart-tap', 150);
    expect(screen.getByText('110 kg')).toBeTruthy();
    expect(screen.getByText(/4 wk ago · \+10 kg vs before/)).toBeTruthy();
  });

  it('selecting the first week has nothing before it to compare with', async () => {
    await setup();
    await tapAt('strength-chart-tap', 0);
    expect(screen.getByText('100 kg')).toBeTruthy();
    expect(screen.getByText('8 wk ago')).toBeTruthy();
  });

  it('clears the selection when tapped again', async () => {
    await setup();
    await tapAt('strength-chart-tap', 0);
    await tapAt('strength-chart-tap', 0);
    expect(screen.getByText('112.5 kg')).toBeTruthy();
  });
});

describe('weekly volume bars, once measured', () => {
  const measured = async (deloadWeek: number | null = null) => {
    await render(<VolumeChart weeks={weeks} range="4W" deloadWeek={deloadWeek} />);
    await act(async () => {
      fireEvent(screen.getByLabelText(/^Weekly volume in tonnes/), 'layout', {
        nativeEvent: { layout: { width: 334, height: 121, x: 0, y: 0 } },
      });
    });
  };
  const fillOf = (i: number) =>
    StyleSheet.flatten(screen.getByTestId(`volume-bar-fill-${i}`).props.style).backgroundColor;

  it('lays the bars out evenly across the measured width', async () => {
    await measured();
    // 4 bars and 3 gaps of 6 across 334: every bar is (334 − 18) / 4 = 79 wide.
    for (let i = 0; i < 4; i++) {
      expect(StyleSheet.flatten(screen.getByTestId(`volume-bar-${i}`).props.style).width).toBe(79);
    }
  });

  it('shows this week as white and the earlier weeks muted', async () => {
    await measured();
    expect([0, 1, 2, 3].map(fillOf)).toEqual([
      colors.textMuted,
      colors.textMuted,
      colors.textMuted,
      colors.textPrimary,
    ]);
  });

  it('turns only the selected bar white, with exactly one white bar', async () => {
    await measured();
    // Bar 1 starts at 85 (79 + 6) and ends at 164; tap its middle.
    await tapAt('volume-chart-tap', 85 + 40);
    expect([0, 1, 2, 3].map(fillOf)).toEqual([
      colors.textMuted,
      colors.textPrimary,
      colors.textMuted,
      colors.textMuted, // this week goes back to muted while another bar is selected
    ]);
    expect(screen.getByText(/2 wk ago · 5\.1 t/)).toBeTruthy();
  });

  it('picks the bar under the finger across the whole width, gaps included', async () => {
    await measured();
    const selectedAt = async (x: number) => {
      await tapAt('volume-chart-tap', x);
      const white = [0, 1, 2, 3].filter((i) => fillOf(i) === colors.textPrimary);
      await tapAt('volume-chart-tap', x); // tap again clears
      return white;
    };
    expect(await selectedAt(2)).toEqual([0]);
    expect(await selectedAt(78)).toEqual([0]);
    expect(await selectedAt(120)).toEqual([1]);
    expect(await selectedAt(250)).toEqual([2]);
    expect(await selectedAt(330)).toEqual([3]);
  });

  it('keeps the deload week hollow, and outlined when selected', async () => {
    await measured(2);
    expect(fillOf(2)).toBe(colors.background);
    await tapAt('volume-chart-tap', 2 * 85 + 40);
    expect(fillOf(2)).toBe(colors.background);
    const style = StyleSheet.flatten(screen.getByTestId('volume-bar-fill-2').props.style);
    expect(style.borderColor).toBe(colors.textPrimary);
  });
});
