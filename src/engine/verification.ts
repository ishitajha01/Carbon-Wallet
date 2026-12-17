import { ENGINE_CONFIG } from './config.ts';
import type {
  FlatSize,
  UtilityType,
  VerificationCheck,
  VerificationResult,
  VerificationVerdict,
} from '../shared/types.ts';

export interface VerificationBillInput {
  utility: UtilityType;
  billing_period_start: string;
  billing_period_end: string;
  previous_reading: number;
  current_reading: number;
  units_consumed: number;
}

export interface ExistingBillPeriod {
  id: string;
  utility: UtilityType;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  verdict: VerificationVerdict;
}

export interface VerificationContext {
  flatSize: FlatSize;
  baselineUnits: number;
  existingBills: ExistingBillPeriod[];
}

function periodsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && endA >= startB;
}

export function verifyBillSubmission(
  bill: VerificationBillInput,
  ctx: VerificationContext,
): VerificationResult {
  const checks: VerificationCheck[] = [];

  // V1: current_reading >= previous_reading
  if (bill.current_reading < bill.previous_reading) {
    checks.push({
      rule: 'V1',
      label: 'Meter progression',
      status: 'reject',
      reason: `Current reading (${bill.current_reading}) is lower than previous reading (${bill.previous_reading}).`,
    });
  } else {
    checks.push({
      rule: 'V1',
      label: 'Meter progression',
      status: 'pass',
      reason: `Meter progressed from ${bill.previous_reading} to ${bill.current_reading}.`,
    });
  }

  // V2: Plausible range for flat size
  const bounds = ENGINE_CONFIG.plausibleMonthlyRanges[ctx.flatSize];
  if (
    bill.units_consumed <= 0 ||
    bill.units_consumed < bounds.min ||
    bill.units_consumed > bounds.max
  ) {
    checks.push({
      rule: 'V2',
      label: 'Flat size plausibility',
      status: 'reject',
      reason: `${bill.units_consumed} kWh falls outside the plausible monthly range (${bounds.min}–${bounds.max} kWh) for a ${ctx.flatSize} flat.`,
    });
  } else {
    checks.push({
      rule: 'V2',
      label: 'Flat size plausibility',
      status: 'pass',
      reason: `${bill.units_consumed} kWh is within the expected ${bounds.min}–${bounds.max} kWh range for a ${ctx.flatSize} flat.`,
    });
  }

  // V3: units_consumed matches current - previous within tolerance
  const meteredDiff = Number((bill.current_reading - bill.previous_reading).toFixed(2));
  const tolerance = Math.max(
    ENGINE_CONFIG.v3Tolerance.minAbsUnits,
    Math.abs(meteredDiff) * ENGINE_CONFIG.v3Tolerance.relativeFraction,
  );
  const delta = Math.abs(bill.units_consumed - meteredDiff);

  if (bill.current_reading >= bill.previous_reading && delta > tolerance) {
    checks.push({
      rule: 'V3',
      label: 'Meter delta match',
      status: 'reject',
      reason: `Reported usage (${bill.units_consumed} kWh) differs from meter difference (${meteredDiff} kWh) by ${delta.toFixed(1)} kWh, exceeding the ±${tolerance.toFixed(1)} kWh tolerance.`,
    });
  } else if (bill.current_reading < bill.previous_reading) {
    checks.push({
      rule: 'V3',
      label: 'Meter delta match',
      status: 'reject',
      reason: 'Cannot match consumed units against a negative meter progression.',
    });
  } else {
    checks.push({
      rule: 'V3',
      label: 'Meter delta match',
      status: 'pass',
      reason: `Consumed ${bill.units_consumed} kWh matches meter delta (${meteredDiff} kWh) within tolerance.`,
    });
  }

  // V6: Duplicate or overlapping billing period rejected
  const duplicate = ctx.existingBills.find(
    (existing) =>
      existing.utility === bill.utility &&
      existing.verdict !== 'rejected' &&
      periodsOverlap(
        bill.billing_period_start,
        bill.billing_period_end,
        existing.billingPeriodStart,
        existing.billingPeriodEnd,
      ),
  );

  if (bill.billing_period_end < bill.billing_period_start) {
    checks.push({
      rule: 'V6',
      label: 'Billing period uniqueness',
      status: 'reject',
      reason: `Billing end date (${bill.billing_period_end}) cannot precede start date (${bill.billing_period_start}).`,
    });
  } else if (duplicate) {
    checks.push({
      rule: 'V6',
      label: 'Billing period uniqueness',
      status: 'reject',
      reason: `A ${bill.utility} bill already exists overlapping ${duplicate.billingPeriodStart} to ${duplicate.billingPeriodEnd}.`,
    });
  } else {
    checks.push({
      rule: 'V6',
      label: 'Billing period uniqueness',
      status: 'pass',
      reason: `Period ${bill.billing_period_start} to ${bill.billing_period_end} has not been claimed before.`,
    });
  }

  // V8: Drop > 50% vs baseline is flagged and held (no credit)
  const hasRejection = checks.some((c) => c.status === 'reject');
  const reductionPct =
    ctx.baselineUnits > 0
      ? ((ctx.baselineUnits - bill.units_consumed) / ctx.baselineUnits) * 100
      : 0;

  if (reductionPct > ENGINE_CONFIG.v8MaxDropPct) {
    checks.push({
      rule: 'V8',
      label: 'Baseline anomaly guard',
      status: 'flag',
      reason: `Usage dropped ${reductionPct.toFixed(1)}% below your ${ctx.baselineUnits} kWh baseline (over the 50% threshold). Bill is held for verification with no credits issued.`,
    });
  } else {
    checks.push({
      rule: 'V8',
      label: 'Baseline anomaly guard',
      status: 'pass',
      reason:
        reductionPct >= 0
          ? `Reduction of ${reductionPct.toFixed(1)}% vs baseline is within the normal verification threshold (≤50%).`
          : `Usage is ${Math.abs(reductionPct).toFixed(1)}% above baseline; within normal audit limits.`,
    });
  }

  const hasFlag = checks.some((c) => c.status === 'flag');
  const verdict: VerificationVerdict = hasRejection
    ? 'rejected'
    : hasFlag
      ? 'flagged'
      : 'accepted';

  const reasons =
    verdict === 'accepted'
      ? [
          'All meter progression, flat-size plausibility, arithmetic, duplicate-period, and baseline anomaly checks passed.',
        ]
      : checks
          .filter((c) => c.status !== 'pass')
          .map((c) => `${c.rule}: ${c.reason}`);

  return { verdict, reasons, checks };
}
