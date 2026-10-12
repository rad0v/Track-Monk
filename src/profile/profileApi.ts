import type { SupabaseClient } from '@supabase/supabase-js';

import { isWeightUnit, type WeightUnit } from '@/units/units';

import { EMPTY_PROFILE, type Profile } from './profile';

/** Plain copy for the failures a profile read or write can hit. */
function friendly(message: string, code?: string): string {
  if (/Network request failed|Failed to fetch|fetch failed/i.test(message)) {
    return 'No connection to the server. Check your internet and try again.';
  }
  if (code === 'PGRST301' || /JWT/i.test(message)) {
    return 'Your session expired. Sign in again.';
  }
  if (code === '42501') return 'The server refused this change.';
  return message;
}

/** The signed-in user's bodyweight and height; empty values when never saved. */
export async function loadProfile(client: SupabaseClient): Promise<Profile> {
  const { data, error } = await client
    .from('profiles')
    .select('bodyweight_kg, height_cm')
    .maybeSingle();
  if (error) throw new Error(friendly(error.message, error.code));
  if (!data) return EMPTY_PROFILE;
  return {
    bodyweightKg: (data.bodyweight_kg as number | null) ?? null,
    heightCm: (data.height_cm as number | null) ?? null,
  };
}

/** Creates or updates the row. user_id comes from the session token (column default). */
export async function saveProfile(client: SupabaseClient, profile: Profile): Promise<void> {
  const { error } = await client.from('profiles').upsert(
    { bodyweight_kg: profile.bodyweightKg, height_cm: profile.heightCm },
    // The column default fills user_id on insert; the conflict is on the primary key.
    { onConflict: 'user_id', defaultToNull: false },
  );
  if (error) throw new Error(friendly(error.message, error.code));
}

/** The saved weight unit, or null when this account has never chosen one. */
export async function loadUnits(client: SupabaseClient): Promise<WeightUnit | null> {
  const { data, error } = await client.from('profiles').select('units').maybeSingle();
  if (error) throw new Error(friendly(error.message, error.code));
  return isWeightUnit(data?.units) ? data.units : null;
}

/** Saves only the unit; bodyweight and height in the row are left as they are. */
export async function saveUnits(client: SupabaseClient, unit: WeightUnit): Promise<void> {
  const { error } = await client
    .from('profiles')
    .upsert({ units: unit }, { onConflict: 'user_id', defaultToNull: false });
  if (error) throw new Error(friendly(error.message, error.code));
}
