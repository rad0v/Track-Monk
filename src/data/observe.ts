import type { Database, SqlExecutor } from '@/db/database';

export type Listener = () => void;

/** Wraps a database so committed writes notify subscribers (for live queries). */
export function observe(db: Database) {
  const listeners = new Set<Listener>();
  const emit = () => listeners.forEach((l) => l());
  const wrapped: Database = {
    ...db,
    run: async (sql, params) => {
      const r = await db.run(sql, params);
      emit();
      return r;
    },
    exec: async (sql) => {
      await db.exec(sql);
      emit();
    },
    transaction: async <T>(fn: (tx: SqlExecutor) => Promise<T>) => {
      const r = await db.transaction(fn);
      emit();
      return r;
    },
  };
  return {
    db: wrapped,
    subscribe(l: Listener) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
