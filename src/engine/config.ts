import type { FlatSize, UtilityType } from '../shared/types.ts';

export interface TariffSlabConfig {
  label: string;
  from: number;
  to: number | null;
  rateInr: number;
}

export const ENGINE_CONFIG = {
  emissionFactorsKgPerUnit: {
    electricity: 0.82,
    water: 0.34,
    gas: 2.02,
  } satisfies Record<UtilityType, number>,

  defaultUnits: {
    electricity: 'kWh',
    water: 'kL',
    gas: 'SCM',
  } satisfies Record<UtilityType, string>,

  electricityTariff: {
    fixedChargeInr: 75,
    slabs: [
      { label: 'Slab 1 (0–100 kWh)', from: 0, to: 100, rateInr: 3.5 },
      { label: 'Slab 2 (101–200 kWh)', from: 100, to: 200, rateInr: 5.2 },
      { label: 'Slab 3 (201–400 kWh)', from: 200, to: 400, rateInr: 7.1 },
      { label: 'Slab 4 (401+ kWh)', from: 400, to: null, rateInr: 8.75 },
    ] satisfies TariffSlabConfig[],
  },

  plausibleMonthlyRanges: {
    '1BHK': { min: 25, max: 450 },
    '2BHK': { min: 45, max: 750 },
    '3BHK': { min: 70, max: 1100 },
    '4BHK': { min: 100, max: 1600 },
  } satisfies Record<FlatSize, { min: number; max: number }>,

  v3Tolerance: {
    minAbsUnits: 2,
    relativeFraction: 0.02,
  },

  v8MaxDropPct: 50,

  credits: {
    kgCo2ePerCredit: 4,
    maxCreditsPerPeriod: 40,
    maxCreditsPerDay: 50,
  },
} as const;
