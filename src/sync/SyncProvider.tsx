import NetInfo from '@react-native-community/netinfo';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useDatabase, useDataChanges } from '@/data/DataProvider';
import { supabase } from '@/lib/supabase';
import { haptic } from '@/motion/haptics';

import { supabaseRemote } from './supabaseRemote';
import { isInitialLoad, SyncService, type SyncState } from './SyncService';

const SyncContext = createContext<SyncService | null>(null);

/**
 * Runs the sync service for the signed-in database: watches connectivity and app
 * foregrounding for autosync, and plays the section 10.2 haptics for manual syncs
 * (Success when done, Warning on failure, moment 22).
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const { isDemo } = useAuth();
  const service = useMemo(
    () =>
      new SyncService(db, supabaseRemote(supabase), {
        onSuccess: (manual) => manual && haptic.success(),
        onFailure: (manual) => manual && haptic.warning(),
        readOnly: isDemo,
      }),
    [db, isDemo],
  );

  useEffect(() => {
    void service.init();
    const unsubNet = NetInfo.addEventListener((net) => {
      // isInternetReachable is null while unknown; treat that as online.
      service.setOnline(!!net.isConnected && net.isInternetReachable !== false);
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') service.onForeground();
    });
    return () => {
      unsubNet();
      appState.remove();
      service.dispose();
    };
  }, [service]);

  useDataChanges(() => void service.onLocalChange());

  return <SyncContext.Provider value={service}>{children}</SyncContext.Provider>;
}

export function useSyncService(): SyncService {
  const s = useContext(SyncContext);
  if (!s) throw new Error('useSyncService must be used inside SyncProvider');
  return s;
}

export function useSyncState(): SyncState {
  const service = useSyncService();
  return useSyncExternalStore(
    (cb) => service.subscribe(cb),
    () => service.getState(),
  );
}

/** True while the account's history is still being downloaded for the first time. */
export function useInitialLoad(): boolean {
  return isInitialLoad(useSyncState());
}
