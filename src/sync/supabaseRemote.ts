import type { SupabaseClient } from '@supabase/supabase-js';

import type { SyncTable } from '@/db/outbox';

import type { PullCursor, RemoteRow, SyncRemote } from './engine';

/**
 * SyncRemote backed by Supabase (PostgREST). Row-level security scopes every
 * request to the signed-in user; user_id is filled in by the column default.
 */
export function supabaseRemote(client: SupabaseClient): SyncRemote {
  return {
    async push(table, rows) {
      const { error } = await client
        .from(table)
        // missing=default: user_id comes from auth.uid() on insert.
        .upsert(rows, { onConflict: 'id', defaultToNull: false });
      if (error) throw new Error(friendly(error.message, error.code));
    },

    async pull(table: SyncTable, cursor: PullCursor, limit: number) {
      let q = client
        .from(table)
        .select('*')
        .order('server_updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit);
      if (table === 'exercises') q = q.eq('is_custom', true);
      if (cursor && 'since' in cursor) {
        q = q.gte('server_updated_at', cursor.since);
      } else if (cursor) {
        q = q.or(
          `server_updated_at.gt."${cursor.afterTs}",and(server_updated_at.eq."${cursor.afterTs}",id.gt.${cursor.afterId})`,
        );
      }
      const { data, error } = await q;
      if (error) throw new Error(friendly(error.message, error.code));
      return (data ?? []) as RemoteRow[];
    },
  };
}

function friendly(message: string, code?: string) {
  if (/Network request failed|Failed to fetch|fetch failed/i.test(message)) {
    return 'No connection to the server.';
  }
  if (code === 'PGRST301' || /JWT/i.test(message))
    return 'Your session expired. Sign in again to sync.';
  if (code === '42501') return 'The server refused these records (permission denied).';
  return message;
}
