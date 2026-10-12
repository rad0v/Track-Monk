import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

import { type Profile } from './profile';
import { loadProfile, saveProfile } from './profileApi';

type State =
  | { status: 'loading' }
  | { status: 'ready'; profile: Profile }
  | { status: 'error'; message: string };

/**
 * The signed-in user's bodyweight and height, read from the server when the Profile
 * screen opens. Saving needs a connection: the profile is not part of the offline outbox.
 */
export function useProfile() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadProfile(supabase).then(
      (profile) => !cancelled && setState({ status: 'ready', profile }),
      (e: unknown) =>
        !cancelled &&
        setState({ status: 'error', message: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((a) => a + 1);
  }, []);

  const save = useCallback(async (profile: Profile) => {
    await saveProfile(supabase, profile);
    setState({ status: 'ready', profile });
  }, []);

  return { state, reload, save };
}
