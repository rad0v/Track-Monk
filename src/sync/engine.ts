import type { Database, SqlExecutor, SqlValue } from '@/db/database';
import { KV, kvGet, kvSet } from '@/db/kv';
import {
  acknowledge,
  entriesFor,
  maxSeq,
  recordFailure,
  SYNC_TABLES,
  type SyncTable,
} from '@/db/outbox';

/**
 * Sync between the local database and the server.
 *
 * Push: send the current state of every row in the outbox, table by table in
 * parent-before-child order. An outbox entry is removed only after the server
 * accepted that row, and only if it was queued before the push started, so an edit
 * made during a push is sent next time. If a request fails, its entries stay with
 * the error attached and nothing on the device is lost.
 *
 * The server resolves conflicts by last-write-wins on `updated_at` and stamps every
 * accepted write with `server_updated_at`. Upserts are keyed by the client UUID, so
 * re-sending a row (for example after an interrupted sync) never creates duplicates.
 *
 * Pull: fetch rows changed since the last cursor, ordered by
 * (server_updated_at, id), and apply them with the same last-write-wins rule. The
 * cursor is moved back by a small overlap each time so rows committed slightly out
 * of order are not skipped; re-applying a row is harmless.
 */

export type RemoteRow = Record<string, unknown> & {
  id: string;
  updated_at: string;
  server_updated_at: string;
};

export type PullCursor = { since: string } | { afterTs: string; afterId: string } | null;

export interface SyncRemote {
  /** Upserts rows by id. Rejects if the server did not accept them. */
  push(table: SyncTable, rows: Record<string, SqlValue | boolean>[]): Promise<void>;
  /** Returns up to `limit` rows ordered by (server_updated_at, id). */
  pull(table: SyncTable, cursor: PullCursor, limit: number): Promise<RemoteRow[]>;
}

export class SyncError extends Error {
  constructor(
    message: string,
    public readonly phase: 'push' | 'pull',
    public readonly table: SyncTable,
    public readonly records: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export type SyncResult = { pushed: number; pulled: number };

export const PUSH_BATCH = 200;
export const PULL_PAGE = 500;
export const PULL_OVERLAP_MS = 60_000;

/** Columns sent to and read from the server, per table. */
const FIELDS: Record<SyncTable, readonly string[]> = {
  exercises: [
    'id',
    'name',
    'equipment',
    'muscle_group',
    'is_custom',
    'created_at',
    'updated_at',
    'deleted_at',
  ],
  workouts: [
    'id',
    'name',
    'status',
    'started_at',
    'ended_at',
    'created_at',
    'updated_at',
    'deleted_at',
  ],
  workout_exercises: [
    'id',
    'workout_id',
    'exercise_id',
    'position',
    'created_at',
    'updated_at',
    'deleted_at',
  ],
  sets: [
    'id',
    'workout_exercise_id',
    'position',
    'weight_kg',
    'reps',
    'completed_at',
    'created_at',
    'updated_at',
    'deleted_at',
  ],
};

const TIMESTAMPS = new Set([
  'started_at',
  'ended_at',
  'completed_at',
  'created_at',
  'updated_at',
  'deleted_at',
]);

function toRemote(table: SyncTable, row: Record<string, SqlValue>) {
  const out: Record<string, SqlValue | boolean> = {};
  for (const f of FIELDS[table]) out[f] = row[f] ?? null;
  if (table === 'exercises') out.is_custom = row.is_custom === 1;
  return out;
}

/** Server timestamps come back as e.g. "2026-10-11T17:02:00.123+00:00"; store ms ISO. */
function normalizeTs(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return new Date(String(v)).toISOString();
}

function fromRemote(table: SyncTable, row: RemoteRow): Record<string, SqlValue> {
  const out: Record<string, SqlValue> = {};
  for (const f of FIELDS[table]) {
    const v = row[f];
    if (TIMESTAMPS.has(f)) out[f] = normalizeTs(v);
    else if (f === 'is_custom') out[f] = v ? 1 : 0;
    else if (typeof v === 'number' || typeof v === 'string' || v === null) out[f] = v;
    else out[f] = v === undefined ? null : String(v);
  }
  return out;
}

function describe(table: SyncTable, n: number) {
  const names: Record<SyncTable, [string, string]> = {
    exercises: ['custom exercise', 'custom exercises'],
    workouts: ['workout', 'workouts'],
    workout_exercises: ['exercise entry', 'exercise entries'],
    sets: ['set', 'sets'],
  };
  return `${n} ${names[table][n === 1 ? 0 : 1]}`;
}

/** Ends a message with a full stop so it can be followed by another sentence. */
function sentence(text: string) {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e)
    return String((e as { message: unknown }).message);
  return String(e);
}

// ---------------------------------------------------------------------------

export async function push(db: Database, remote: SyncRemote): Promise<number> {
  const upTo = await maxSeq(db);
  let pushed = 0;
  for (const table of SYNC_TABLES) {
    const entries = await entriesFor(db, table, upTo);
    for (let i = 0; i < entries.length; i += PUSH_BATCH) {
      const batch = entries.slice(i, i + PUSH_BATCH);
      const ids = batch.map((e) => e.row_id);
      const rows = await db.all<Record<string, SqlValue>>(
        `SELECT * FROM ${table} WHERE id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      const payload = rows
        .filter((r) => table !== 'exercises' || r.is_custom === 1)
        .map((r) => toRemote(table, r));
      const seqs = batch.map((e) => e.seq);
      try {
        if (payload.length > 0) await remote.push(table, payload);
      } catch (e) {
        await db.transaction((tx) => recordFailure(tx, seqs, errorMessage(e)));
        throw new SyncError(
          `Couldn't send ${describe(table, batch.length)}. ${sentence(errorMessage(e))}`,
          'push',
          table,
          batch.length,
          e,
        );
      }
      await db.transaction((tx) => acknowledge(tx, seqs));
      pushed += payload.length;
    }
  }
  return pushed;
}

/** Applies server rows with last-write-wins. Never writes to the outbox. */
export async function applyRemoteRows(tx: SqlExecutor, table: SyncTable, rows: RemoteRow[]) {
  let applied = 0;
  for (const remoteRow of rows) {
    const row = fromRemote(table, remoteRow);
    const local = await tx.first<{ updated_at: string }>(
      `SELECT updated_at FROM ${table} WHERE id = ?`,
      [row.id as string],
    );
    const cols = FIELDS[table];
    if (!local) {
      await tx.run(
        `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
        cols.map((c) => row[c] ?? null),
      );
      applied++;
    } else if ((row.updated_at as string) > local.updated_at) {
      const rest = cols.filter((c) => c !== 'id');
      await tx.run(`UPDATE ${table} SET ${rest.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [
        ...rest.map((c) => row[c] ?? null),
        row.id as string,
      ]);
      // The server's version won; a pending local change to this row is obsolete.
      await tx.run('DELETE FROM outbox WHERE table_name = ? AND row_id = ?', [
        table,
        row.id as string,
      ]);
      applied++;
    }
  }
  return applied;
}

export async function pull(db: Database, remote: SyncRemote): Promise<number> {
  let pulled = 0;
  for (const table of SYNC_TABLES) {
    const stored = await kvGet(db, KV.cursor(table));
    let cursor: PullCursor = stored
      ? { since: new Date(Date.parse(stored) - PULL_OVERLAP_MS).toISOString() }
      : null;
    let newest = stored;
    for (;;) {
      let rows: RemoteRow[];
      try {
        rows = await remote.pull(table, cursor, PULL_PAGE);
      } catch (e) {
        throw new SyncError(
          `Couldn't download changes. ${sentence(errorMessage(e))}`,
          'pull',
          table,
          0,
          e,
        );
      }
      if (rows.length === 0) break;
      pulled += await db.transaction((tx) => applyRemoteRows(tx, table, rows));
      const last = rows[rows.length - 1]!;
      cursor = { afterTs: last.server_updated_at, afterId: last.id };
      if (!newest || Date.parse(last.server_updated_at) >= Date.parse(newest)) {
        newest = last.server_updated_at;
      }
      // Save progress per page so an interrupted pull resumes near where it stopped.
      await kvSet(db, KV.cursor(table), newest);
      if (rows.length < PULL_PAGE) break;
    }
  }
  return pulled;
}

/** Push, then pull. Push failures stop the sync; local data is untouched. */
export async function syncOnce(db: Database, remote: SyncRemote): Promise<SyncResult> {
  const pushed = await push(db, remote);
  const pulled = await pull(db, remote);
  return { pushed, pulled };
}
