/** Clock used by repositories. Tests replace it to control timestamps. */
let clock: () => number = () => Date.now();

export function setClock(fn: () => number) {
  clock = fn;
}

export function resetClock() {
  clock = () => Date.now();
}

export function nowIso(): string {
  return new Date(clock()).toISOString();
}

/**
 * Next `updated_at` for a row. Always later than the previous value, even if the
 * device clock moved backwards, so an edit never loses last-write-wins to the
 * version it replaced.
 */
export function nextUpdatedAt(previous: string | null | undefined): string {
  const now = clock();
  const prev = previous ? Date.parse(previous) : 0;
  return new Date(Math.max(now, prev + 1)).toISOString();
}
