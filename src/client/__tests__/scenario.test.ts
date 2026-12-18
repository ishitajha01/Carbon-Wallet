import { describe, expect, it } from 'vitest';
import { estimateScenario, scenarioDefaults } from '../scenario.ts';

describe('dynamic calculator', () => {
  it('converts appliance watts expressed in kW and minutes to kWh', () => {
    const r = estimateScenario(scenarioDefaults.electricity);
    expect(r.units).toBeCloseTo(36);
    expect(r.rupees).toBeCloseTo(255.6);
    expect(r.kgCo2e).toBeCloseTo(29.52);
  });
  it('converts water litres to kilolitres', () => expect(estimateScenario(scenarioDefaults.water).units).toBeCloseTo(1.2));
  it('calculates piped gas volume', () => expect(estimateScenario(scenarioDefaults.gas).units).toBeCloseTo(1.875));
  it('supports zero change', () => expect(estimateScenario({...scenarioDefaults.electricity, minutesSaved: 0})).toEqual({ units:0, rupees:0, kgCo2e:0 }));
  it('rejects negative, nonfinite, and out-of-range inputs', () => {
    for (const patch of [{rate:-1},{days:32},{minutesSaved:1441},{intensity:Infinity},{days:1.5}]) {
      expect(() => estimateScenario({...scenarioDefaults.electricity,...patch})).toThrow(RangeError);
    }
  });
});
