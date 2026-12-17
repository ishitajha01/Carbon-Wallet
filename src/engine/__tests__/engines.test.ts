import { describe, expect, it } from 'vitest';
import { verifyBillSubmission } from '../verification.ts';
import {
  buildCoachComputedFacts,
  computeBaselineAverage,
  computeCreditsForBill,
  computeElectricitySlabTariff,
  computeFootprintAndSavings,
} from '../footprint.ts';

describe('Verification Engine (V1, V2, V3, V6, V8)', () => {
  const baseContext = {
    flatSize: '2BHK' as const,
    baselineUnits: 320,
    existingBills: [
      {
        id: 'bill-oct',
        utility: 'electricity' as const,
        billingPeriodStart: '2026-10-01',
        billingPeriodEnd: '2026-10-31',
        verdict: 'accepted' as const,
      },
    ],
  };

  it('accepts a valid bill with verified reduction <= 50%', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-11-01',
        billing_period_end: '2026-11-30',
        previous_reading: 4120,
        current_reading: 4368,
        units_consumed: 248,
      },
      baseContext,
    );

    expect(result.verdict).toBe('accepted');
    expect(result.checks.every((c) => c.status === 'pass')).toBe(true);
  });

  it('V1: rejects when current reading is less than previous reading', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-11-01',
        billing_period_end: '2026-11-30',
        previous_reading: 4500,
        current_reading: 4300,
        units_consumed: 200,
      },
      baseContext,
    );

    expect(result.verdict).toBe('rejected');
    expect(result.checks.find((c) => c.rule === 'V1')?.status).toBe('reject');
  });

  it('V2: rejects when consumption is outside plausible range for flat size', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-11-01',
        billing_period_end: '2026-11-30',
        previous_reading: 4000,
        current_reading: 5200,
        units_consumed: 1200,
      },
      baseContext, // 2BHK max is 750
    );

    expect(result.verdict).toBe('rejected');
    expect(result.checks.find((c) => c.rule === 'V2')?.status).toBe('reject');
  });

  it('V3: rejects when units_consumed mismatches current - previous beyond tolerance', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-11-01',
        billing_period_end: '2026-11-30',
        previous_reading: 4000,
        current_reading: 4250,
        units_consumed: 280,
      },
      baseContext,
    );

    expect(result.verdict).toBe('rejected');
    expect(result.checks.find((c) => c.rule === 'V3')?.status).toBe('reject');
  });

  it('V3: allows minor rounding tolerance within 2%', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-11-01',
        billing_period_end: '2026-11-30',
        previous_reading: 4000,
        current_reading: 4250,
        units_consumed: 252, // diff is 250, tolerance is 5 (2%)
      },
      baseContext,
    );

    expect(result.verdict).toBe('accepted');
    expect(result.checks.find((c) => c.rule === 'V3')?.status).toBe('pass');
  });

  it('V6: rejects duplicate or overlapping billing periods', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-10-15',
        billing_period_end: '2026-11-15',
        previous_reading: 4000,
        current_reading: 4250,
        units_consumed: 250,
      },
      baseContext,
    );

    expect(result.verdict).toBe('rejected');
    expect(result.checks.find((c) => c.rule === 'V6')?.status).toBe('reject');
  });

  it('V8: flags and holds when drop exceeds 50% vs baseline', () => {
    const result = verifyBillSubmission(
      {
        utility: 'electricity',
        billing_period_start: '2026-11-01',
        billing_period_end: '2026-11-30',
        previous_reading: 4000,
        current_reading: 4120,
        units_consumed: 120, // 62.5% drop vs 320 baseline
      },
      baseContext,
    );

    expect(result.verdict).toBe('flagged');
    expect(result.checks.find((c) => c.rule === 'V8')?.status).toBe('flag');
  });
});

describe('Footprint, Tariff, Credits, and Coach Facts Engine', () => {
  it('computes baseline average from seeded past months', () => {
    expect(computeBaselineAverage([310, 330, 340, 300])).toBe(320);
  });

  it('computes slab-based tariff and distance to next slab accurately', () => {
    const tariff = computeElectricitySlabTariff(248);
    // Fixed 75 + 100*3.5 (350) + 100*5.2 (520) + 48*7.1 (340.8) = 1285.8
    expect(tariff.energyChargeInr).toBe(1210.8);
    expect(tariff.totalCostInr).toBe(1285.8);
    expect(tariff.distanceToNextSlab.currentSlabLabel).toContain('Slab 3');
    expect(tariff.distanceToNextSlab.unitsToNextSlab).toBe(152);
  });

  it('computes CO2e, savings, and reduction percentage vs baseline', () => {
    const footprint = computeFootprintAndSavings(248, 320, 'electricity');
    expect(footprint.co2eKg).toBe(203.36);
    expect(footprint.unitsSaved).toBe(72);
    expect(footprint.reductionPct).toBe(22.5);
    expect(footprint.co2eSavedKg).toBe(59.04);
    expect(footprint.rupeesSaved).toBeGreaterThan(0);
  });

  it('issues credits only for accepted bills with verified reduction and enforces idempotency and caps', () => {
    const accepted = computeCreditsForBill({
      verdict: 'accepted',
      reductionPct: 22.5,
      co2eSavedKg: 59.04,
      alreadyAwardedForPeriod: false,
      creditsAwardedToday: 0,
    });
    expect(accepted.eligible).toBe(true);
    expect(accepted.creditsAwarded).toBe(14); // floor(59.04 / 4)

    const duplicatePeriod = computeCreditsForBill({
      verdict: 'accepted',
      reductionPct: 22.5,
      co2eSavedKg: 59.04,
      alreadyAwardedForPeriod: true,
      creditsAwardedToday: 0,
    });
    expect(duplicatePeriod.eligible).toBe(false);
    expect(duplicatePeriod.creditsAwarded).toBe(0);

    const flaggedV8 = computeCreditsForBill({
      verdict: 'flagged',
      reductionPct: 62.5,
      co2eSavedKg: 164,
      alreadyAwardedForPeriod: false,
      creditsAwardedToday: 0,
    });
    expect(flaggedV8.eligible).toBe(false);
    expect(flaggedV8.creditsAwarded).toBe(0);
  });

  it('builds deterministic coach computed facts with engine saving ranges', () => {
    const footprint = computeFootprintAndSavings(248, 320, 'electricity');
    const facts = buildCoachComputedFacts({
      householdName: 'Maple 5A',
      flatSize: '2BHK',
      footprint,
      peerMedianReductionPct: 14.2,
      userRank: 3,
      totalPeers: 13,
    });

    expect(facts.tipOptions).toHaveLength(3);
    expect(facts.tipOptions[0].saving_range).toContain('₹');
    expect(facts.tipOptions[0].saving_range).toContain('kWh');
  });
});
