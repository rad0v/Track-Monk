import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useDatabase } from '@/data/DataProvider';
import { kvGet, kvSet, KV } from '@/db/kv';
import { supabase } from '@/lib/supabase';
import { loadUnits, saveUnits } from '@/profile/profileApi';

import { DEFAULT_UNIT, isWeightUnit, type WeightUnit } from './units';

import { UnitsContext } from './useUnits';

/**
 * The weight unit (kg or lb) for the signed-in account. It is kept in the account's
 * database on the phone, so every screen shows it instantly and offline. Unless
 * `mirror` is off (the demo account stores nothing on the server), the choice is also
 * saved to the profile, so a new phone starts with the same one.
 */
export function UnitsProvider({ mirror, children }: { mirror: boolean; children: ReactNode }) {
  const db = useDatabase();
  const [unit, setUnitState] = useState<WeightUnit>(DEFAULT_UNIT);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await kvGet(db, KV.units);
      if (cancelled) return;
      if (isWeightUnit(stored)) setUnitState(stored);
      setReady(true);
      if (isWeightUnit(stored) || !mirror) return;
      // First time on this phone: start from the choice saved with the account.
      try {
        const remote = await loadUnits(supabase);
        if (remote && !cancelled && (await kvGet(db, KV.units)) === null) {
          await kvSet(db, KV.units, remote);
          setUnitState(remote);
        }
      } catch {
        // Offline: kg until the user picks one.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [db, mirror]);

  const setUnit = useCallback(
    async (next: WeightUnit) => {
      setUnitState(next);
      await kvSet(db, KV.units, next);
      // Best effort: the phone's copy is what the screens use.
      if (mirror) void saveUnits(supabase, next).catch(() => undefined);
    },
    [db, mirror],
  );

  const value = useMemo(() => ({ unit, setUnit }), [unit, setUnit]);
  if (!ready) return null;
  return <UnitsContext.Provider value={value}>{children}</UnitsContext.Provider>;
}
