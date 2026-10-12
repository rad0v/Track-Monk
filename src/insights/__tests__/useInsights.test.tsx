import { act, renderHook, waitFor } from '@testing-library/react-native';

import { InsightsError, type InsightsRequest, type InsightsResponse } from '../api';
import { clearInsightsMemory, useInsights } from '../useInsights';
import { modelReply, validStats } from '../testing/fixtures';
import type { Insight, Range } from '../../../supabase/functions/_shared/insights';

const insights = (kinds: string[]): Insight[] =>
  (JSON.parse(modelReply(kinds)) as { insights: Insight[] }).insights;

function response(over: Partial<InsightsResponse> = {}): InsightsResponse {
  return {
    ok: true,
    mode: 'highlights',
    range: '12W',
    highlights: insights(['progress', 'plateau']),
    full: null,
    sessions: 41,
    generatedAt: '2026-10-11T18:00:00.000Z',
    cached: false,
    regenerationsLeft: 2,
    ...over,
  };
}

const full = () => insights(['progress', 'plateau', 'balance', 'consistency']);

type Fetch = jest.Mock<Promise<InsightsResponse>, [InsightsRequest]>;
const mockFetch = (impl: (request: InsightsRequest) => Promise<InsightsResponse>): Fetch =>
  jest.fn<Promise<InsightsResponse>, [InsightsRequest]>(impl);

function setup(fetcher: Fetch, initial: { scope?: string; range?: Range; enabled?: boolean } = {}) {
  return renderHook(
    (props: { scope: string; range: Range; enabled: boolean }) =>
      useInsights({ ...props, stats: validStats(), fetcher }),
    { initialProps: { scope: 'alice', range: '12W', enabled: true, ...initial } },
  );
}

beforeEach(() => clearInsightsMemory());

describe('useInsights', () => {
  it('loads highlights by itself, once', async () => {
    let release: () => void = () => {};
    const fetcher: Fetch = mockFetch(
      () => new Promise<InsightsResponse>((resolve) => (release = () => resolve(response()))),
    );
    const { result, rerender } = await setup(fetcher);
    expect(result.current.loading).toBe(true); // waiting for the answer
    expect(result.current.highlights).toBeNull();

    await act(async () => release());
    expect(result.current.loading).toBe(false);
    expect(result.current.highlights).toHaveLength(2);
    expect(result.current.full).toBeNull();
    expect(result.current.sessions).toBe(41);
    expect(result.current.regenerationsLeft).toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]![0]).toMatchObject({ mode: 'highlights' });

    await rerender({ scope: 'alice', range: '12W', enabled: true });
    expect(fetcher).toHaveBeenCalledTimes(1); // no second request
  });

  it('shows saved insights straight away when the tab is opened again', async () => {
    const fetcher: Fetch = mockFetch(async () => response());
    const first = await setup(fetcher);
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    await first.unmount();

    const second = await setup(fetcher);
    expect(second.result.current.loading).toBe(false); // already there on the first render
    expect(second.result.current.highlights).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does nothing until there is enough training', async () => {
    const fetcher: Fetch = mockFetch(async () => response());
    const { result } = await setup(fetcher, { enabled: false });
    expect(result.current.loading).toBe(false);
    expect(result.current.highlights).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fetches again for another range, and keeps accounts apart', async () => {
    const fetcher: Fetch = mockFetch(async (req) => response({ range: req.stats.range }));
    const { result, rerender } = await setup(fetcher);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await rerender({ scope: 'alice', range: '4W', enabled: true });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await rerender({ scope: 'bob', range: '12W', enabled: true });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3)); // not alice's saved copy
  });

  it('makes full insights only when asked', async () => {
    const fetcher: Fetch = mockFetch(async (req) =>
      req.mode === 'full'
        ? response({ mode: 'full', full: full(), highlights: full().slice(0, 2) })
        : response(),
    );
    const { result } = await setup(fetcher);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetcher).toHaveBeenCalledTimes(1);

    await act(async () => result.current.loadFull());
    await waitFor(() => expect(result.current.full).not.toBeNull());
    expect(result.current.full).toHaveLength(4);
    expect(result.current.highlights).toEqual(result.current.full!.slice(0, 2));
    expect(result.current.fullLoading).toBe(false);
    expect(fetcher.mock.calls[1]![0]).toMatchObject({ mode: 'full', force: false });
  });

  it('shows that full insights are being made while it waits', async () => {
    let finish: (r: InsightsResponse) => void = () => {};
    const fetcher: Fetch = mockFetch((req) =>
      req.mode === 'full'
        ? new Promise<InsightsResponse>((resolve) => (finish = resolve))
        : Promise.resolve(response()),
    );
    const { result } = await setup(fetcher);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.loadFull());
    expect(result.current.fullLoading).toBe(true);
    expect(result.current.highlights).toHaveLength(2); // still showing the highlights
    await act(async () => result.current.loadFull()); // a second tap does nothing
    expect(fetcher).toHaveBeenCalledTimes(2);
    await act(async () => finish(response({ mode: 'full', full: full() })));
    expect(result.current.fullLoading).toBe(false);
  });

  it('refreshes full insights with force, and reports how many are left', async () => {
    let left = 2;
    const fetcher: Fetch = mockFetch(async (req) => {
      if (req.mode === 'highlights') return response();
      if (req.force) left -= 1;
      return response({ mode: 'full', full: full(), regenerationsLeft: left });
    });
    const { result } = await setup(fetcher);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.loadFull());
    await waitFor(() => expect(result.current.full).not.toBeNull());
    await act(async () => result.current.regenerate());
    await waitFor(() => expect(result.current.regenerationsLeft).toBe(1));
    expect(fetcher.mock.calls[2]![0]).toMatchObject({ mode: 'full', force: true });
  });

  it('keeps the saved insights and shows why when a refresh is refused', async () => {
    const fetcher: Fetch = mockFetch(async (req) => {
      if (req.mode === 'highlights') return response();
      if (req.force) {
        throw new InsightsError('limit_reached', "You've refreshed insights 2 times today.");
      }
      return response({ mode: 'full', full: full(), regenerationsLeft: 2 });
    });
    const { result } = await setup(fetcher);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.loadFull());
    await waitFor(() => expect(result.current.full).not.toBeNull());
    await act(async () => result.current.regenerate());
    await waitFor(() => expect(result.current.fullError?.code).toBe('limit_reached'));
    expect(result.current.full).toHaveLength(4); // still there
    expect(result.current.regenerationsLeft).toBe(0); // and none left
  });

  it('shows an error and lets the user try again', async () => {
    let fail = true;
    const fetcher: Fetch = mockFetch(async () => {
      if (fail) throw new InsightsError('offline', 'Insights need a connection.');
      return response();
    });
    const { result } = await setup(fetcher);
    await waitFor(() => expect(result.current.error?.code).toBe('offline'));
    expect(result.current.loading).toBe(false);
    expect(result.current.highlights).toBeNull();

    fail = false;
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.highlights).toHaveLength(2));
    expect(result.current.error).toBeNull();
  });

  it('turns an unexpected failure into a plain message', async () => {
    const fetcher: Fetch = mockFetch(async () => {
      throw new Error('boom: internal detail');
    });
    const { result } = await setup(fetcher);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error!.message).not.toMatch(/boom|internal/);
  });
});

describe('useInsights with a weight unit', () => {
  it('sends the unit and keeps each unit separate', async () => {
    const fetcher: Fetch = mockFetch(async () => response());
    const { rerender, result } = await renderHook(
      (props: { unit: 'kg' | 'lb' }) =>
        useInsights({
          scope: 'alice',
          range: '12W',
          unit: props.unit,
          stats: validStats(),
          enabled: true,
          fetcher,
        }),
      { initialProps: { unit: 'kg' as 'kg' | 'lb' } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetcher.mock.calls[0]![0]).toMatchObject({ mode: 'highlights', unit: 'kg' });

    // Switching to pounds asks for insights worded in pounds.
    await rerender({ unit: 'lb' });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(fetcher.mock.calls[1]![0]).toMatchObject({ unit: 'lb' });

    // Switching back shows what was already loaded for kilograms, with no new request.
    await rerender({ unit: 'kg' });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.highlights).toHaveLength(2);
  });
});
