export type CalculatorUtility = 'electricity' | 'water' | 'gas';

export interface Scenario {
  utility: CalculatorUtility;
  intensity: number; // kW, litres/minute, or m³/hour
  minutesSaved: number;
  days: number;
  rate: number; // ₹ per billing unit
  factor: number; // kg CO₂e per billing unit
}

export const scenarioDefaults: Record<CalculatorUtility, Scenario> = {
  electricity: { utility: 'electricity', intensity: 1.2, minutesSaved: 60, days: 30, rate: 7.1, factor: 0.82 },
  water: { utility: 'water', intensity: 8, minutesSaved: 5, days: 30, rate: 30, factor: 0.34 },
  gas: { utility: 'gas', intensity: 0.25, minutesSaved: 15, days: 30, rate: 55, factor: 2.02 },
};

export function estimateScenario(s: Scenario) {
  const fields = [s.intensity, s.minutesSaved, s.days, s.rate, s.factor];
  if (fields.some(v => !Number.isFinite(v) || v < 0) || s.minutesSaved > 1440 || s.days > 31 || !Number.isInteger(s.days)) {
    throw new RangeError('Use non-negative finite assumptions, up to 1440 minutes/day and 31 whole days.');
  }
  const units = s.utility === 'water'
    ? s.intensity * s.minutesSaved * s.days / 1000
    : s.intensity * s.minutesSaved / 60 * s.days;
  return { units, rupees: units * s.rate, kgCo2e: units * s.factor };
}
