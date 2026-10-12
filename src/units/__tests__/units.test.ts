/**
 * @jest-environment node
 */
import { formatSet, formatVolume, formatWeight } from '@/lib/format';
import { recordLabel } from '@/db/records';

import {
  fromUnit,
  isWeightUnit,
  KG_PER_LB,
  maxWeight,
  toUnit,
  unitWord,
  volumeUnit,
  volumeUnitWord,
  weightStep,
} from '../units';

describe('conversion', () => {
  it('leaves kilograms alone', () => {
    expect(toUnit(82.5, 'kg')).toBe(82.5);
    expect(fromUnit(82.5, 'kg')).toBe(82.5);
  });

  it('converts between kilograms and pounds with the international pound', () => {
    expect(KG_PER_LB).toBe(0.45359237);
    expect(toUnit(100, 'lb')).toBeCloseTo(220.462, 3);
    expect(fromUnit(220.462262, 'lb')).toBeCloseTo(100, 4);
  });

  it('round-trips typical gym weights so they read back the same', () => {
    for (const lb of [45, 95, 135, 185, 225, 315, 405, 12.5, 2.5]) {
      expect(formatWeight(fromUnit(lb, 'lb'), 'lb')).toBe(String(lb));
    }
  });

  it('knows which values are units', () => {
    expect(isWeightUnit('kg')).toBe(true);
    expect(isWeightUnit('lb')).toBe(true);
    expect(isWeightUnit('stone')).toBe(false);
    expect(isWeightUnit(null)).toBe(false);
  });
});

describe('labels and limits', () => {
  it('names each unit for screen readers and volume', () => {
    expect(unitWord('kg')).toBe('kilograms');
    expect(unitWord('lb')).toBe('pounds');
    expect(volumeUnit('kg')).toBe('t');
    expect(volumeUnit('lb')).toBe('klb');
    expect(volumeUnitWord('kg')).toBe('tonnes');
    expect(volumeUnitWord('lb')).toBe('thousand pounds');
  });

  it('steps a plate pair in kg and 5 in lb', () => {
    expect(weightStep('kg')).toBe(2.5);
    expect(weightStep('lb')).toBe(5);
  });

  it('caps the weight a set can hold in the unit shown', () => {
    expect(maxWeight('kg')).toBe(9999);
    expect(maxWeight('lb')).toBe(22044); // 9999 kg is 22044.02 lb
    expect(fromUnit(maxWeight('lb'), 'lb')).toBeLessThan(10000);
  });
});

describe('formatting in the chosen unit', () => {
  it('formats a weight, a set and a volume', () => {
    expect(formatWeight(80)).toBe('80');
    expect(formatWeight(80, 'lb')).toBe('176.37');
    expect(formatSet(60, 8, 'kg')).toBe('60 × 8');
    expect(formatSet(61.2349, 5, 'lb')).toBe('135 × 5');
    expect(formatVolume(10965)).toBe('10,965');
    expect(formatVolume(10965, 'lb')).toBe('24,174');
  });

  it('words a personal record in the chosen unit', () => {
    expect(recordLabel('weight', 100, 'lb')).toBe('Heaviest weight');
    expect(recordLabel('reps', 100)).toBe('Most reps at 100 kg');
    expect(recordLabel('reps', 61.2349, 'lb')).toBe('Most reps at 135 lb');
  });
});
