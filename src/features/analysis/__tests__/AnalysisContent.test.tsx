import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { loadAnalysis, type AnalysisBase } from '@/db/analysis';
import type { Database } from '@/db/database';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { generateDemoData } from '@/demo/generate';

import type { InsightsRequest, InsightsResponse } from '@/insights/api';
import { clearInsightsMemory } from '@/insights/useInsights';
import { UnitsContext } from '@/units/useUnits';

import { validateRequest } from '../../../../supabase/functions/_shared/insights';
import { AnalysisContent } from '../AnalysisContent';
import { InsightsSection } from '../InsightsSection';

jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const NOW = new Date('2026-10-11T18:00:00.000Z');
let db: Database;

async function seed(workoutLimit = Infinity): Promise<AnalysisBase> {
  const demo = generateDemoData({ today: NOW, stamp: NOW.toISOString() });
  const workouts = demo.workouts.slice(0, workoutLimit);
  const ids = new Set(workouts.map((w) => w.id));
  const entries = demo.workout_exercises.filter((e) => ids.has(e.workout_id));
  const entryIds = new Set(entries.map((e) => e.id));
  for (const w of workouts) {
    await db.run(
      `INSERT INTO workouts (id, name, status, started_at, ended_at, created_at, updated_at)
       VALUES (?, ?, 'completed', ?, ?, ?, ?)`,
      [w.id, w.name, w.started_at, w.ended_at, w.created_at, w.updated_at],
    );
  }
  for (const e of entries) {
    await db.run(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [e.id, e.workout_id, e.exercise_id, e.position, e.created_at, e.updated_at],
    );
  }
  for (const s of demo.sets.filter((x) => entryIds.has(x.workout_exercise_id))) {
    await db.run(
      `INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.id,
        s.workout_exercise_id,
        s.position,
        s.weight_kg,
        s.reps,
        s.completed_at,
        s.created_at,
        s.updated_at,
      ],
    );
  }
  return loadAnalysis(db, NOW);
}

beforeEach(async () => {
  clearInsightsMemory();
  db = await openTestDatabase();
});
afterEach(async () => {
  await db.close();
});

const inPounds = (ui: ReactElement) => (
  <UnitsContext.Provider value={{ unit: 'lb', setUnit: async () => {} }}>
    {ui}
  </UnitsContext.Provider>
);

describe('AnalysisContent in pounds', () => {
  it('shows volume, weekly volume, lifts and records in pounds', async () => {
    const base = await seed();
    await render(<AnalysisContent base={base} />);
    const volumeLabel = () =>
      screen.getByLabelText(/^Volume \d/).props.accessibilityLabel as string;
    const kgVolume = Number(/^Volume (\d+\.\d) tonnes/.exec(volumeLabel())![1]);
    await screen.unmount();

    await render(inPounds(<AnalysisContent base={base} />));
    const lbVolume = Number(/^Volume (\d+\.\d) thousand pounds/.exec(volumeLabel())![1]);
    expect(lbVolume / kgVolume).toBeCloseTo(2.2046, 1);
    expect(screen.getByLabelText(/^Weekly volume in thousand pounds, week 1: /)).toBeTruthy();
    expect(screen.getByText('thousand pounds')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Squat'));
    expect(screen.getByLabelText(/^Back Squat: [\d.]+ pounds, \+[\d.]+ lb,/)).toBeTruthy();
    expect(screen.queryByText('tonnes')).toBeNull();
  });
});

describe('AnalysisContent', () => {
  it('shows the new-user guidance until there are three workouts', async () => {
    const base = await seed(1);
    await render(<AnalysisContent base={base} />);
    expect(screen.getByText('Not enough data yet')).toBeTruthy();
    expect(screen.getByLabelText('1 of 3 workouts logged')).toBeTruthy();
    expect(screen.getByLabelText('Volume and weekly stats: 2 more workouts')).toBeTruthy();
    expect(screen.getByText('Start a workout')).toBeTruthy();
    expect(screen.queryByText('Estimated 1RM')).toBeNull();
  });

  it('shows summary, both charts and records for the demo history', async () => {
    const base = await seed();
    await render(<AnalysisContent base={base} />);
    expect(screen.getByText('Last 12 weeks')).toBeTruthy();
    expect(screen.getByLabelText('Period')).toBeTruthy();
    expect(screen.getByText('Estimated 1RM')).toBeTruthy();
    expect(screen.getByText('Weekly volume')).toBeTruthy();
    expect(screen.getByText('Recent records')).toBeTruthy();
    // The four main lifts are offered as chips.
    for (const name of ['Bench', 'Squat', 'Deadlift', 'OHP']) {
      expect(screen.getByLabelText(name)).toBeTruthy();
    }
    expect(screen.getByLabelText(/^Volume \d+\.\d tonnes/)).toBeTruthy();
    expect(screen.getByLabelText(/^45 sessions/)).toBeTruthy();
    expect(screen.getByLabelText(/^Weekly volume in tonnes, week 1: /)).toBeTruthy();
  });

  it('switches range and lift', async () => {
    const base = await seed();
    await render(<AnalysisContent base={base} />);
    await fireEvent.press(screen.getByLabelText('4W'));
    expect(screen.getByText('Last 4 weeks')).toBeTruthy();
    expect(screen.getByLabelText(/^15 sessions/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('6M'));
    expect(screen.getByText('Last 6 months')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Squat'));
    expect(screen.getByLabelText(/^Back Squat: /)).toBeTruthy();
  });

  it('opens a lift from the records list', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    const base = await seed();
    await render(<AnalysisContent base={base} />);
    const row = screen.getAllByRole('link')[0]!;
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/exercise/[id]',
      params: { id: expect.any(String) },
    });
  });
  it('shows insights after the charts: highlights first, the full set on request', async () => {
    const base = await seed();
    const sent: InsightsRequest[] = [];
    const fetcher = jest.fn(async (req: InsightsRequest): Promise<InsightsResponse> => {
      sent.push(req);
      const all = [
        { kind: 'progress', text: 'Bench press is up 7.5 kg in 12 weeks.' },
        { kind: 'plateau', text: 'Deadlift has held at 160 kg for 4 weeks.' },
        { kind: 'balance', text: 'Push volume is 1.4 times your pull volume.' },
      ] as const;
      return {
        ok: true,
        mode: req.mode,
        range: req.stats.range,
        highlights: all.slice(0, 2).map((i) => ({ ...i })),
        full: req.mode === 'full' ? all.map((i) => ({ ...i })) : null,
        sessions: req.stats.sessions,
        generatedAt: new Date().toISOString(),
        cached: false,
        regenerationsLeft: 2,
      };
    });
    await render(
      <AnalysisContent
        base={base}
        renderInsights={(view) => (
          <InsightsSection view={view} scope="user-1" canRegenerate fetcher={fetcher} />
        )}
      />,
    );

    // Highlights arrive by themselves.
    await waitFor(() => expect(screen.getByText('PROGRESS')).toBeTruthy());
    expect(screen.getByText('PLATEAU')).toBeTruthy();
    expect(screen.queryByText('BALANCE')).toBeNull();
    expect(screen.getByText(/From 45 sessions/)).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(1);

    // The full set only on request.
    await fireEvent.press(screen.getByLabelText('See full insights'));
    await waitFor(() => expect(screen.getByText('BALANCE')).toBeTruthy());
    expect(screen.getByText('2 of 2 refreshes left today')).toBeTruthy();
    expect(sent.map((r) => r.mode)).toEqual(['highlights', 'full']);

    // What the app sends is a small summary the server accepts as it is.
    for (const request of sent) {
      expect(validateRequest(request).ok).toBe(true);
      expect(JSON.stringify(request)).not.toMatch(/started_at|workout_id|set_id/);
    }
  });

  it('keeps the new-user screen free of insights', async () => {
    const base = await seed(1);
    const fetcher = jest.fn();
    await render(
      <AnalysisContent
        base={base}
        renderInsights={(view) => (
          <InsightsSection view={view} scope="user-1" canRegenerate fetcher={fetcher} />
        )}
      />,
    );
    expect(screen.getByText('Not enough data yet')).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('AnalysisContent while the history downloads', () => {
  it('says it is loading, not "not enough data", when nothing has arrived yet', async () => {
    const base = await seed(0);
    await render(<AnalysisContent base={base} loading />);
    expect(screen.getByText('Loading your data')).toBeTruthy();
    expect(screen.getByText('Downloading your training history')).toBeTruthy();
    expect(screen.queryByText('Not enough data yet')).toBeNull();
    expect(screen.getByLabelText(/^Downloading your training history\./)).toBeTruthy();
  });

  it('shows the new-user guidance once nothing is loading', async () => {
    const base = await seed(0);
    await render(<AnalysisContent base={base} loading={false} />);
    expect(screen.getByText('Not enough data yet')).toBeTruthy();
    expect(screen.queryByText('Loading your data')).toBeNull();
  });

  it('shows what has arrived with a note that more is coming', async () => {
    const base = await seed();
    await render(<AnalysisContent base={base} loading />);
    expect(screen.getByText('Still loading')).toBeTruthy();
    expect(screen.getByText('Estimated 1RM')).toBeTruthy(); // the charts are already there
  });

  it('shows no loading note once everything is in', async () => {
    const base = await seed();
    await render(<AnalysisContent base={base} />);
    expect(screen.queryByText('Still loading')).toBeNull();
  });
});
