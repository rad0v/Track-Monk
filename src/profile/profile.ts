import { formatWeight } from '@/lib/format';
import { fromUnit, toUnit, type WeightUnit } from '@/units/units';

/** Bodyweight in kilograms and height in centimetres, as stored. */
export type Profile = { bodyweightKg: number | null; heightCm: number | null };

export const EMPTY_PROFILE: Profile = { bodyweightKg: null, heightCm: null };

/** Accepted ranges. The database allows more; these catch typos like 8250 or 17.8. */
export const LIMITS = {
  bodyweightKg: { min: 20, max: 500 },
  heightCm: { min: 50, max: 260 },
} as const;

export type DetailsField = 'name' | 'bodyweight' | 'height';

export type DetailsInput = { name: string; bodyweight: string; height: string };

export type DetailsResult =
  | { ok: true; name: string; profile: Profile }
  | { ok: false; errors: Partial<Record<DetailsField, string>> };

const MAX_NAME = 60;

/** "82.5" and "82,5" both read as 82.5. Empty is allowed (null); anything else is not. */
function parseMeasure(text: string): { ok: true; value: number | null } | { ok: false } {
  const t = text.trim().replace(',', '.');
  if (t === '') return { ok: true, value: null };
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return { ok: false };
  return { ok: true, value: Number(t) };
}

/**
 * Checks the three Profile fields and turns them into values to save. Bodyweight is typed
 * in `unit` (kg or lb) and returned in kilograms; height is always centimetres.
 */
export function validateDetails(input: DetailsInput, unit: WeightUnit = 'kg'): DetailsResult {
  const errors: Partial<Record<DetailsField, string>> = {};
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name) errors.name = 'Enter your name.';
  else if (name.length > MAX_NAME) errors.name = `Use ${MAX_NAME} characters or fewer.`;

  let bodyweightKg: number | null = null;
  const weight = parseMeasure(input.bodyweight);
  if (!weight.ok) {
    errors.bodyweight = `Enter a number in ${unit}, like ${unit === 'kg' ? '82.5' : '181.5'}.`;
  } else if (weight.value !== null) {
    const kg = fromUnit(weight.value, unit);
    const { min, max } = LIMITS.bodyweightKg;
    if (kg < min - 1e-9 || kg > max + 1e-9) {
      // Whole numbers inside the range, so the message never offers a value it rejects.
      errors.bodyweight = `Enter ${Math.ceil(toUnit(min, unit))} to ${Math.floor(toUnit(max, unit))} ${unit}.`;
    } else {
      bodyweightKg = kg;
    }
  }

  let heightCm: number | null = null;
  const height = parseMeasure(input.height);
  if (!height.ok) {
    errors.height = 'Enter a number in cm, like 178.';
  } else if (height.value !== null) {
    const { min, max } = LIMITS.heightCm;
    if (height.value < min || height.value > max) errors.height = `Enter ${min} to ${max} cm.`;
    else heightCm = height.value;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, name, profile: { bodyweightKg, heightCm } };
}

/** Height as shown in its field: 178 → "178", null → "". */
export const measureText = (n: number | null): string => (n === null ? '' : formatWeight(n));

/** Bodyweight (stored in kg) as shown in its field in `unit`: 82.5 kg → "181.88" lb. */
export const bodyweightText = (kg: number | null, unit: WeightUnit): string =>
  kg === null ? '' : formatWeight(kg, unit);

/**
 * A bodyweight being typed, moved to the other unit so the number keeps its meaning when
 * the unit switch is used mid-edit: "185" lb → "83.91" kg. Empty stays empty; text that
 * is not a number gives null (the caller drops it).
 */
export function convertWeightText(text: string, from: WeightUnit, to: WeightUnit): string | null {
  const parsed = parseMeasure(text);
  if (!parsed.ok) return null;
  if (parsed.value === null) return '';
  return formatWeight(fromUnit(parsed.value, from), to);
}

/** "Arjun Kapoor" → first name "Arjun", last name "Kapoor". */
export function splitName(name: string): { firstName: string; lastName: string } {
  const [firstName = '', ...rest] = name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(' ') };
}

export const sameProfile = (a: Profile, b: Profile) =>
  a.bodyweightKg === b.bodyweightKg && a.heightCm === b.heightCm;
