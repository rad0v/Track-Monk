import type { Database } from '@/db/database';
import { KV, kvGet, kvSet } from '@/db/kv';
import { maxSeq, pendingCount } from '@/db/outbox';

import {
  errorMessage,
  pull,
  SyncError,
  syncOnce,
  type SyncRemote,
  type SyncResult,
} from './engine';

export type SyncFailure = { title: string; message: string; at: string };

export type SyncState = {
  /** Records saved on this phone only. */
  pending: number;
  lastSyncedAt: string | null;
  running: boolean;
  autosync: boolean;
  online: boolean;
  error: SyncFailure | null;
  /** Download only: nothing on this phone is ever sent to the server (the demo account). */
  readOnly: boolean;
};

/**
 * True while this phone has never finished a sync and one is running or about to start:
 * the first download of an account's history (always the case for the demo account, whose
 * data is cleared each time the app opens). Screens use it to say "loading" instead of
 * showing an empty state. It ends when the first sync succeeds or fails, and it is false
 * offline or with autosync off, because then nothing is on its way.
 */
export function isInitialLoad(s: SyncState): boolean {
  return s.lastSyncedAt === null && !s.error && (s.running || (s.online && s.autosync));
}

type Trigger = 'manual' | 'auto';

/** Delay before an automatic retry after the nth consecutive failure. */
const BACKOFF_MS = [10_000, 30_000, 60_000, 300_000];
const AUTOSYNC_DEBOUNCE_MS = 1500;

/**
 * Owns sync for one signed-in database: manual "Sync now", the autosync toggle
 * (sync whenever online and something changed), single-flight runs, retry
 * backoff, and the state the UI shows.
 */
export class SyncService {
  private state: SyncState = {
    pending: 0,
    lastSyncedAt: null,
    running: false,
    autosync: true,
    online: true,
    error: null,
    readOnly: false,
  };
  private listeners = new Set<(s: SyncState) => void>();
  private inFlight: Promise<SyncResult | null> | null = null;
  private again = false;
  private debounce: ReturnType<typeof setTimeout> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  /** Highest outbox seq seen. Only user writes insert outbox rows; sync never does. */
  private lastSeq = 0;
  private disposed = false;

  constructor(
    private db: Database,
    private remote: SyncRemote,
    private hooks: {
      onSuccess?: (manual: boolean) => void;
      onFailure?: (manual: boolean) => void;
      debounceMs?: number;
      backoffMs?: number[];
      /**
       * Download changes but never upload. Used for the demo account, whose seeded
       * data must stay as it is: anything entered while exploring stays on the phone.
       */
      readOnly?: boolean;
    } = {},
  ) {
    this.state = { ...this.state, readOnly: !!hooks.readOnly };
  }

  private get debounceMs() {
    return this.hooks.debounceMs ?? AUTOSYNC_DEBOUNCE_MS;
  }

  private get backoff() {
    return this.hooks.backoffMs ?? BACKOFF_MS;
  }

  /** Starts (or restarts) the service: loads state and runs autosync if due. */
  async init() {
    this.disposed = false;
    const [auto, last, err] = await Promise.all([
      kvGet(this.db, KV.autosync),
      kvGet(this.db, KV.lastSyncedAt),
      kvGet(this.db, KV.lastError),
    ]);
    this.set({
      autosync: auto !== '0', // on by default
      lastSyncedAt: last,
      error: err ? (JSON.parse(err) as SyncFailure) : null,
      pending: this.hooks.readOnly ? 0 : await pendingCount(this.db),
    });
    this.lastSeq = await maxSeq(this.db);
    this.scheduleAuto(0);
  }

  getState() {
    return this.state;
  }

  subscribe(l: (s: SyncState) => void) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  /**
   * Call after any committed write. Writes made by sync itself (acknowledging or
   * recording failures) only update the count; they never trigger another sync,
   * so a failing server is retried on the backoff schedule, not in a loop.
   */
  async onLocalChange() {
    if (this.disposed || this.hooks.readOnly) return;
    const [pending, seq] = await Promise.all([pendingCount(this.db), maxSeq(this.db)]);
    if (pending !== this.state.pending) this.set({ pending });
    if (seq > this.lastSeq) {
      this.lastSeq = seq;
      if (this.inFlight) this.again = true;
      else this.scheduleAuto(this.debounceMs);
    }
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.set({ online });
    if (online) {
      this.failures = 0;
      this.scheduleAuto(0);
    }
  }

  async setAutosync(on: boolean) {
    this.set({ autosync: on });
    await kvSet(this.db, KV.autosync, on ? '1' : '0');
    if (on) this.scheduleAuto(0);
  }

  dismissError() {
    this.set({ error: null });
    void kvSet(this.db, KV.lastError, null);
  }

  /** App returned to the foreground. */
  onForeground() {
    this.scheduleAuto(0);
  }

  private scheduleAuto(delay: number) {
    if (this.disposed || !this.state.autosync || !this.state.online) return;
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.debounce = null;
      void this.sync('auto');
    }, delay);
  }

  /**
   * Runs one sync. Concurrent calls share the run in flight; a call that arrives
   * during a run schedules exactly one more run afterwards.
   */
  async sync(trigger: Trigger = 'manual'): Promise<SyncResult | null> {
    if (this.disposed) return null;
    if (this.inFlight) {
      this.again = true;
      return this.inFlight;
    }
    if (trigger === 'auto' && (!this.state.autosync || !this.state.online)) return null;
    if (this.retry) {
      clearTimeout(this.retry);
      this.retry = null;
    }
    this.inFlight = this.run(trigger === 'manual');
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = null;
      if (this.again && !this.disposed) {
        this.again = false;
        this.scheduleAuto(0);
      }
    }
  }

  private async run(manual: boolean): Promise<SyncResult | null> {
    this.set({ running: true });
    try {
      if (!this.state.online) {
        throw new Error("You're offline. Your records are safe on this phone.");
      }
      const result: SyncResult = this.hooks.readOnly
        ? { pushed: 0, pulled: await pull(this.db, this.remote) }
        : await syncOnce(this.db, this.remote);
      const now = new Date().toISOString();
      await kvSet(this.db, KV.lastSyncedAt, now);
      await kvSet(this.db, KV.lastError, null);
      this.failures = 0;
      this.set({
        running: false,
        lastSyncedAt: now,
        error: null,
        pending: this.hooks.readOnly ? 0 : await pendingCount(this.db),
      });
      this.hooks.onSuccess?.(manual);
      return result;
    } catch (e) {
      // Reading the count can itself fail if the database closed (sign-out mid-sync).
      const pending = this.hooks.readOnly
        ? 0
        : await pendingCount(this.db).catch(() => this.state.pending);
      const failure: SyncFailure = {
        title: 'Sync failed',
        message:
          e instanceof SyncError
            ? `${e.message} ${pending} ${pending === 1 ? 'record is' : 'records are'} still on this phone.`
            : errorMessage(e),
        at: new Date().toISOString(),
      };
      await kvSet(this.db, KV.lastError, JSON.stringify(failure)).catch(() => {});
      this.set({ running: false, error: failure, pending });
      if (this.disposed) return null;
      this.hooks.onFailure?.(manual);
      if (this.state.autosync && this.state.online) {
        const delay = this.backoff[Math.min(this.failures, this.backoff.length - 1)]!;
        this.failures++;
        this.retry = setTimeout(() => void this.sync('auto'), delay);
      }
      return null;
    }
  }

  /**
   * Stops timers and automatic runs. Subscribers are kept (they unsubscribe
   * themselves), so the service can be started again with init().
   */
  dispose() {
    this.disposed = true;
    if (this.debounce) clearTimeout(this.debounce);
    if (this.retry) clearTimeout(this.retry);
    this.debounce = null;
    this.retry = null;
  }

  /** Resolves once any run in flight has finished (used by sign-out and tests). */
  async idle() {
    while (this.inFlight) await this.inFlight;
  }
}
