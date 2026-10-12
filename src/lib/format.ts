import { toUnit, type WeightUnit } from '@/units/units';

/** Number and date formatting that matches the design export. */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A weight in kilograms, shown in `unit`: 80 → "80", 82.5 → "82.5", 61.235 (lb) → "135". */
export function formatWeight(kg: number, unit: WeightUnit = 'kg'): string {
  return String(Math.round(toUnit(kg, unit) * 100) / 100);
}

/** A volume in kilograms, shown in `unit` with thousands separators: 10965 → "10,965". */
export function formatVolume(kg: number, unit: WeightUnit = 'kg'): string {
  return formatThousands(toUnit(kg, unit));
}

/** 10965 → "10,965". */
export function formatThousands(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "82.5 × 6" */
export function formatSet(kg: number, reps: number, unit: WeightUnit = 'kg'): string {
  return `${formatWeight(kg, unit)} × ${reps}`;
}

/** Elapsed time as "42:18" or "1:02:05". */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/** Rest countdown "1:24". */
export const formatRest = (seconds: number) => formatClock(seconds * 1000);

/** Whole minutes between two ISO times. */
export function durationMinutes(startIso: string, endIso: string | null): number {
  if (!endIso) return 0;
  return Math.max(0, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60000));
}

/** "SUNDAY · 11 OCT" (callers uppercase via the eyebrow style). */
export function formatEyebrowDate(d: Date): string {
  return `${DAYS[d.getDay()]} · ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Sun 11 Oct" */
export function formatShortDate(d: Date): string {
  return `${DAYS[d.getDay()]!.slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "11 Oct" */
export function formatDayMonth(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export const dayOfWeekShort = (d: Date) => DAYS[d.getDay()]!.slice(0, 3).toUpperCase();

/** "17:02" */
export function formatTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "Today, 07:12", "Yesterday, 18:30", "Wed 7 Oct, 09:00" */
export function formatRelativeDateTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : formatShortDate(d);
  return `${day}, ${formatTime(d)}`;
}

/** Monday 00:00 (local) of the week containing `d`. */
export function startOfWeek(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - offset);
  return x;
}

export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
