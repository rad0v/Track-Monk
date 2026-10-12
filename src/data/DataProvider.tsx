import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
} from 'react';

import type { Database } from '@/db/database';
import { resetLocalData } from '@/db/demo';
import { openUserDatabase } from '@/db/expo';

import { observe, type Listener } from './observe';

type Ctx = { db: Database; subscribe: (l: Listener) => () => void };
const DataContext = createContext<Ctx | null>(null);

/** Opens the user's own database file. Rendered only while signed in. */
export function DataProvider({
  userId,
  resetOnOpen,
  children,
  fallback,
}: {
  userId: string;
  /** Clear everything entered on this phone first (the demo account). */
  resetOnOpen?: boolean;
  children: ReactNode;
  fallback: ReactNode;
}) {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    let opened: Database | null = null;
    openUserDatabase(userId)
      .then(async (db) => {
        if (resetOnOpen) await resetLocalData(db);
        return db;
      })
      .then((db) => {
        opened = db;
        if (cancelled) {
          void db.close();
          return;
        }
        setCtx(observe(db));
      })
      .catch((e: Error) => !cancelled && setError(e));
    return () => {
      cancelled = true;
      setCtx(null);
      if (opened) void opened.close();
    };
  }, [userId, resetOnOpen]);

  if (error) throw error;
  if (!ctx) return <>{fallback}</>;
  return <DataContext.Provider value={ctx}>{children}</DataContext.Provider>;
}

export function useDatabase(): Database {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useDatabase must be used inside DataProvider');
  return ctx.db;
}

export function useDataChanges(listener: Listener) {
  const ctx = useContext(DataContext);
  const onChange = useEffectEvent(listener);
  useEffect(() => ctx?.subscribe(() => onChange()), [ctx]);
}

/**
 * Runs a read query and re-runs it after every committed write, or when `deps`
 * (primitive values the query reads) change. Returns `undefined` until the first
 * result arrives.
 */
export function useLiveQuery<T>(
  query: (db: Database) => Promise<T>,
  deps: readonly (string | number | boolean | null | undefined)[],
): T | undefined {
  const db = useDatabase();
  const [data, setData] = useState<T | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const run = useEffectEvent(query);
  const key = JSON.stringify(deps);

  useDataChanges(() => setTick((t) => t + 1));

  useEffect(() => {
    let cancelled = false;
    run(db)
      .then((r) => !cancelled && setData(r))
      .catch((e) => console.warn('Query failed', e));
    return () => {
      cancelled = true;
    };
  }, [db, tick, key]);

  return data;
}
