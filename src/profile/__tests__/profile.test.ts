import {
  bodyweightText,
  convertWeightText,
  measureText,
  sameProfile,
  splitName,
  validateDetails,
} from '../profile';

const input = (over: Partial<Parameters<typeof validateDetails>[0]> = {}) => ({
  name: 'Arjun Kapoor',
  bodyweight: '82.5',
  height: '178',
  ...over,
});

describe('validateDetails', () => {
  it('reads valid details', () => {
    expect(validateDetails(input())).toEqual({
      ok: true,
      name: 'Arjun Kapoor',
      profile: { bodyweightKg: 82.5, heightCm: 178 },
    });
  });

  it('accepts a decimal comma and tidies the name', () => {
    expect(validateDetails(input({ name: '  Arjun   Kapoor ', bodyweight: '82,5' }))).toMatchObject(
      {
        ok: true,
        name: 'Arjun Kapoor',
        profile: { bodyweightKg: 82.5 },
      },
    );
  });

  it('lets bodyweight and height stay empty', () => {
    expect(validateDetails(input({ bodyweight: '', height: '  ' }))).toEqual({
      ok: true,
      name: 'Arjun Kapoor',
      profile: { bodyweightKg: null, heightCm: null },
    });
  });

  it('asks for a name', () => {
    expect(validateDetails(input({ name: '   ' }))).toEqual({
      ok: false,
      errors: { name: 'Enter your name.' },
    });
  });

  it('rejects text that is not a number', () => {
    const result = validateDetails(input({ bodyweight: 'heavy', height: '5 ft' }));
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(result.errors.bodyweight).toMatch(/number in kg/);
      expect(result.errors.height).toMatch(/number in cm/);
    }
  });

  it('rejects values outside a sensible range, naming the range', () => {
    const result = validateDetails(input({ bodyweight: '8250', height: '17.8' }));
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(result.errors.bodyweight).toBe('Enter 20 to 500 kg.');
      expect(result.errors.height).toBe('Enter 50 to 260 cm.');
    }
  });

  it('rejects negative numbers and more than two decimals', () => {
    expect(validateDetails(input({ bodyweight: '-80' })).ok).toBe(false);
    expect(validateDetails(input({ bodyweight: '80.123' })).ok).toBe(false);
  });

  it('reports every problem at once', () => {
    const result = validateDetails({ name: '', bodyweight: 'x', height: '1' });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual(['bodyweight', 'height', 'name']);
  });
});

describe('helpers', () => {
  it('shows a saved value without trailing zeros', () => {
    expect(measureText(82.5)).toBe('82.5');
    expect(measureText(178)).toBe('178');
    expect(measureText(null)).toBe('');
  });

  it('splits a name into first and last', () => {
    expect(splitName('Arjun Kapoor')).toEqual({ firstName: 'Arjun', lastName: 'Kapoor' });
    expect(splitName('Mary Jane Watson')).toEqual({ firstName: 'Mary', lastName: 'Jane Watson' });
    expect(splitName('  Arjun ')).toEqual({ firstName: 'Arjun', lastName: '' });
  });

  it('compares profiles', () => {
    expect(
      sameProfile({ bodyweightKg: 80, heightCm: 180 }, { bodyweightKg: 80, heightCm: 180 }),
    ).toBe(true);
    expect(
      sameProfile({ bodyweightKg: 80, heightCm: 180 }, { bodyweightKg: 81, heightCm: 180 }),
    ).toBe(false);
  });
});

describe('bodyweight in pounds', () => {
  it('reads pounds and returns kilograms', () => {
    const result = validateDetails(input({ bodyweight: '185' }), 'lb');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.profile.bodyweightKg).toBeCloseTo(83.9146, 3);
  });

  it('leaves height in centimetres whatever the weight unit', () => {
    const result = validateDetails(input({ height: '178' }), 'lb');
    expect(result).toMatchObject({ ok: true, profile: { heightCm: 178 } });
  });

  it('names the range in pounds, and never offers a value it rejects', () => {
    const low = validateDetails(input({ bodyweight: '40' }), 'lb');
    expect(low).toMatchObject({ ok: false, errors: { bodyweight: 'Enter 45 to 1102 lb.' } });
    expect(validateDetails(input({ bodyweight: '45' }), 'lb').ok).toBe(true);
    expect(validateDetails(input({ bodyweight: '1102' }), 'lb').ok).toBe(true);
    expect(validateDetails(input({ bodyweight: '1103' }), 'lb').ok).toBe(false);
  });

  it('asks for a number in the chosen unit', () => {
    const result = validateDetails(input({ bodyweight: 'heavy' }), 'lb');
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.errors.bodyweight).toBe('Enter a number in lb, like 181.5.');
  });

  it('shows a saved bodyweight in the unit', () => {
    expect(bodyweightText(82.5, 'kg')).toBe('82.5');
    expect(bodyweightText(82.5, 'lb')).toBe('181.88');
    expect(bodyweightText(null, 'lb')).toBe('');
  });

  it('moves a typed bodyweight to the other unit', () => {
    expect(convertWeightText('185', 'lb', 'kg')).toBe('83.91');
    expect(convertWeightText('90', 'kg', 'lb')).toBe('198.42');
    expect(convertWeightText('', 'kg', 'lb')).toBe('');
    expect(convertWeightText('abc', 'kg', 'lb')).toBeNull();
  });
});
