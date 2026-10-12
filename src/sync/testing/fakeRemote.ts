import type { SqlValue } from '@/db/database';
import type { SyncTable } from '@/db/outbox';

import type { PullCursor, RemoteRow, SyncRemote } from '../engine';

const PARENT: Partial<Record<SyncTable, [string, SyncTable]>> = {
  workout_exercises: ['workout_id', 'workouts'],
  sets: ['workout_exercise_id', 'workout_exercises'],
};

/**
 * In-memory stand-in for the Supabase tables, with the same rules as the real
 * migration: upsert by id, last-write-wins on updated_at (older writes are ignored),
 * a server_updated_at stamp on every accepted write, and parent rows required.
 */
export class FakeRemote implements SyncRemote {
  tables: Record<SyncTable, Map<string, RemoteRow>> = {
    exercises: new Map(),
    workouts: new Map(),
    workout_exercises: new Map(),
    sets: new Map(),
  };
  private micros = Date.parse('2026-10-11T00:00:00.000Z') * 1000;
  pushCalls = 0;
  /** Return an error to make the next push for a table fail. */
  failPush: (table: SyncTable) => Error | null = () => null;
  /** Accept the rows, then throw, as if the connection dropped before the reply. */
  dropReply: (table: SyncTable) => boolean = () => false;
  offline = false;

  /** Postgres-style timestamp with microseconds and +00:00. */
  private stamp(): string {
    this.micros += 1;
    const ms = Math.floor(this.micros / 1000);
    const us = String(this.micros % 1000).padStart(3, '0');
    return new Date(ms).toISOString().replace('Z', `${us}+00:00`);
  }

  async push(table: SyncTable, rows: Record<string, SqlValue | boolean>[]) {
    this.pushCalls++;
    if (this.offline) throw new Error('Network request failed');
    const err = this.failPush(table);
    if (err) throw err;
    const parent = PARENT[table];
    for (const r of rows) {
      if (parent && !this.tables[parent[1]].has(String(r[parent[0]]))) {
        throw new Error(`insert or update on table "${table}" violates foreign key constraint`);
      }
    }
    for (const r of rows) {
      const existing = this.tables[table].get(String(r.id));
      if (existing && String(r.updated_at) < existing.updated_at) continue;
      this.tables[table].set(String(r.id), {
        ...(r as Record<string, unknown>),
        id: String(r.id),
        updated_at: String(r.updated_at),
        // Postgres returns timestamptz with an offset; make the client normalize it.
        created_at: String(r.created_at).replace('Z', '+00:00'),
        server_updated_at: this.stamp(),
      });
    }
    if (this.dropReply(table)) throw new Error('Network request failed');
  }

  async pull(table: SyncTable, cursor: PullCursor, limit: number) {
    if (this.offline) throw new Error('Network request failed');
    let rows = [...this.tables[table].values()].sort((a, b) =>
      a.server_updated_at === b.server_updated_at
        ? a.id.localeCompare(b.id)
        : a.server_updated_at < b.server_updated_at
          ? -1
          : 1,
    );
    if (table === 'exercises') rows = rows.filter((r) => r.is_custom === true);
    if (cursor && 'since' in cursor) {
      const since = Date.parse(cursor.since);
      rows = rows.filter((r) => Date.parse(r.server_updated_at) >= since);
    } else if (cursor) {
      rows = rows.filter(
        (r) =>
          r.server_updated_at > cursor.afterTs ||
          (r.server_updated_at === cursor.afterTs && r.id > cursor.afterId),
      );
    }
    return rows.slice(0, limit).map((r) => ({ ...r }));
  }

  count(table: SyncTable) {
    return this.tables[table].size;
  }
}
