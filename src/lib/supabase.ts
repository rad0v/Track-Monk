import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** False until .env.local is filled in; the app shows setup steps instead of crashing. */
export const supabaseConfigured = /^https?:\/\//.test(url) && key.length > 0;

type TokenGetter = () => Promise<string | null>;
let getToken: TokenGetter = async () => null;

/**
 * Called by AuthProvider with Clerk's getToken. Every request then carries the current
 * Clerk session token, which Supabase verifies through its third-party auth integration.
 */
export function setSupabaseTokenGetter(fn: TokenGetter) {
  getToken = fn;
}

/**
 * Supabase client for data and Edge Functions only. Sign-in is Clerk's job, so this
 * client keeps no session of its own (supabase.auth is unavailable with accessToken).
 * Clerk refreshes its short-lived token; getToken always returns a valid one.
 */
export const supabase = createClient(
  supabaseConfigured ? url : 'http://localhost:54321',
  supabaseConfigured ? key : 'missing-key',
  { accessToken: () => getToken() },
);
