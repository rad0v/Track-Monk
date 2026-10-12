import { createContext, useContext } from 'react';

import { DEFAULT_UNIT, type WeightUnit } from './units';

export type UnitsValue = {
  unit: WeightUnit;
  setUnit(unit: WeightUnit): Promise<void>;
};

// Without a provider (tests, the component gallery) screens show kilograms.
export const UnitsContext = createContext<UnitsValue>({
  unit: DEFAULT_UNIT,
  setUnit: async () => {},
});

/** The weight unit to show, and a way to change it. */
export function useUnits(): UnitsValue {
  return useContext(UnitsContext);
}
