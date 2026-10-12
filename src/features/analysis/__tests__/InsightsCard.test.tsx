import { fireEvent, render, screen } from '@testing-library/react-native';

import { InsightsError } from '@/insights/api';
import type { InsightsState } from '@/insights/useInsights';

import type { Insight } from '../../../../supabase/functions/_shared/insights';
import { InsightsCard, updatedLabel } from '../InsightsCard';

const item = (kind: Insight['kind'], text: string): Insight => ({ kind, text });
const highlights = [
  item('progress', 'Bench press is up 7.5 kg in 12 weeks.'),
  item('plateau', 'Deadlift has held at 160 kg for 4 weeks.'),
];
const full = [
  ...highlights,
  item('balance', 'Push volume is 1.4 times your pull volume.'),
  item('consistency', 'You train 3.4 times a week.'),
];

const state = (over: Partial<InsightsState> = {}): InsightsState => ({
  highlights: null,
  full: null,
  sessions: null,
  generatedAt: null,
  regenerationsLeft: null,
  loading: false,
  fullLoading: false,
  error: null,
  fullError: null,
  ...over,
});

const handlers = () => ({
  onLoadFull: jest.fn(),
  onRegenerate: jest.fn(),
  onRetry: jest.fn(),
});

const loaded = (over: Partial<InsightsState> = {}) =>
  state({
    highlights,
    sessions: 41,
    generatedAt: new Date().toISOString(),
    regenerationsLeft: 2,
    ...over,
  });

describe('InsightsCard', () => {
  it('shows a waiting state while highlights load', async () => {
    await render(
      <InsightsCard
        state={state({ loading: true })}
        canRegenerate
        notEnough={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText('Reading your training…')).toBeTruthy();
    expect(screen.queryByText('See full insights')).toBeNull();
  });

  it('shows the highlights with the numbered kind labels and a way to see more', async () => {
    const h = handlers();
    await render(<InsightsCard state={loaded()} canRegenerate notEnough={false} {...h} />);
    expect(screen.getByText('01')).toBeTruthy();
    expect(screen.getByText('PROGRESS')).toBeTruthy();
    expect(screen.getByText('Bench press is up 7.5 kg in 12 weeks.')).toBeTruthy();
    expect(screen.getByText('PLATEAU')).toBeTruthy();
    expect(screen.queryByText('BALANCE')).toBeNull(); // not in the highlights
    expect(screen.getByText(/From 41 sessions · updated today/)).toBeTruthy();
    // No refresh button until there are full insights.
    expect(screen.queryByLabelText(/Refresh insights/)).toBeNull();

    await fireEvent.press(screen.getByLabelText('See full insights'));
    expect(h.onLoadFull).toHaveBeenCalledTimes(1);
  });

  it('shows a pulse in place of the button while the full insights are made', async () => {
    await render(
      <InsightsCard
        state={loaded({ fullLoading: true })}
        canRegenerate
        notEnough={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText('Analysing your training…')).toBeTruthy();
    expect(screen.queryByLabelText('See full insights')).toBeNull();
    expect(screen.getByText('PROGRESS')).toBeTruthy(); // highlights stay visible
  });

  it('shows all the full insights, the refresh button and how many refreshes are left', async () => {
    const h = handlers();
    await render(
      <InsightsCard
        state={loaded({ full, highlights: full.slice(0, 2), regenerationsLeft: 1 })}
        canRegenerate
        notEnough={false}
        {...h}
      />,
    );
    expect(screen.getAllByText(/^0\d$/)).toHaveLength(4);
    expect(screen.getByText('BALANCE')).toBeTruthy();
    expect(screen.getByText('1 of 2 refreshes left today')).toBeTruthy();
    expect(screen.queryByLabelText('See full insights')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Refresh insights, 1 left today'));
    expect(h.onRegenerate).toHaveBeenCalledTimes(1);
  });

  it('disables the refresh button when none are left today', async () => {
    const h = handlers();
    await render(
      <InsightsCard
        state={loaded({ full, regenerationsLeft: 0 })}
        canRegenerate
        notEnough={false}
        {...h}
      />,
    );
    const button = screen.getByLabelText('No refreshes left today');
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button);
    expect(h.onRegenerate).not.toHaveBeenCalled();
    expect(screen.getByText('0 of 2 refreshes left today')).toBeTruthy();
  });

  it('explains a refused refresh without hiding the insights', async () => {
    await render(
      <InsightsCard
        state={loaded({
          full,
          regenerationsLeft: 0,
          fullError: new InsightsError(
            'limit_reached',
            "You've refreshed insights 2 times today. It resets at midnight UTC.",
          ),
        })}
        canRegenerate
        notEnough={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText('No refreshes left')).toBeTruthy();
    expect(screen.getByText(/2 times today/)).toBeTruthy();
    expect(screen.getByText('BALANCE')).toBeTruthy();
  });

  it('hides refreshing for the demo account', async () => {
    await render(
      <InsightsCard
        state={loaded({ full })}
        canRegenerate={false}
        notEnough={false}
        {...handlers()}
      />,
    );
    expect(screen.queryByLabelText(/Refresh insights|No refreshes left/)).toBeNull();
    expect(screen.queryByText(/refreshes left today/)).toBeNull();
    expect(screen.getByText('BALANCE')).toBeTruthy();
  });

  it('shows an error with a way to try again', async () => {
    const h = handlers();
    await render(
      <InsightsCard
        state={state({
          error: new InsightsError(
            'offline',
            'Insights need a connection. Check your internet and try again.',
          ),
        })}
        canRegenerate
        notEnough={false}
        {...h}
      />,
    );
    expect(screen.getByText(/need a connection/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Try again'));
    expect(h.onRetry).toHaveBeenCalledTimes(1);
  });

  it('says insights are not ready yet, with nothing to press, when there is too little training', async () => {
    await render(<InsightsCard state={state()} canRegenerate notEnough {...handlers()} />);
    expect(
      screen.getByText(/appear after you have trained in at least two different weeks/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('See full insights')).toBeNull();
  });
});

describe('updatedLabel', () => {
  const now = new Date(2026, 9, 11, 18, 0);
  it('says today, yesterday, or the date', () => {
    expect(updatedLabel(new Date(2026, 9, 11, 7, 0).toISOString(), now)).toBe('updated today');
    expect(updatedLabel(new Date(2026, 9, 10, 23, 0).toISOString(), now)).toBe('updated yesterday');
    expect(updatedLabel(new Date(2026, 9, 5, 12, 0).toISOString(), now)).toBe('updated 5 Oct');
  });
});
