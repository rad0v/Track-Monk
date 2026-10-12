/**
 * Weight units. Every weight is stored, synced and compared in kilograms; the unit only
 * changes how weights are shown and typed. Height stays in centimetres.
 */

export const WEIGHT_UNITS = ['kg', 'lb'] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

export const DEFAULT_UNIT: WeightUnit = 'kg';

export const KG_PER_LB = 0.45359237;

export const isWeightUnit = (v: unknown): v is WeightUnit => v === 'kg' || v === 'lb';

/** Kilograms as a number in the unit to show: 61.235 kg → 135 lb. */
export const toUnit = (kg: number, unit: WeightUnit): number =>
  unit === 'lb' ? kg / KG_PER_LB : kg;

/** A number typed in the unit back to kilograms: 135 lb → 61.235 kg. */
export const fromUnit = (value: number, unit: WeightUnit): number =>
  unit === 'lb' ? value * KG_PER_LB : value;

/** For screen readers: "kilograms" or "pounds". */
export const unitWord = (unit: WeightUnit): string => (unit === 'kg' ? 'kilograms' : 'pounds');

/** How much the weight stepper moves per tap: a 2.5 kg plate pair, or 5 lb. */
export const weightStep = (unit: WeightUnit): number => (unit === 'kg' ? 2.5 : 5);

/** Largest weight a set can hold (the server allows under 10,000 kg), in the unit. */
export const maxWeight = (unit: WeightUnit): number => Math.floor(toUnit(9999, unit));

/** Weekly and total volume on the Analysis charts: tonnes, or thousands of pounds. */
export const volumeUnit = (unit: WeightUnit): string => (unit === 'kg' ? 't' : 'klb');
export const volumeUnitWord = (unit: WeightUnit): string =>
  unit === 'kg' ? 'tonnes' : 'thousand pounds';
