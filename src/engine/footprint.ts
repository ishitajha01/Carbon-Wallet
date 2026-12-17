import { ENGINE_CONFIG } from './config.ts';
import type {
  CoachComputedFacts,
  CoachTipOption,
  CreditCalculationResult,
  DistanceToNextSlab,
  FlatSize,
  FootprintResult,
  SlabChargeBreakdown,
  UtilityType,
  VerificationVerdict,
} from '../shared/types.ts';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeBaselineAverage(pastMonthsUnits: number[]): number {
  if (pastMonthsUnits.length === 0) return 0;
  const total = pastMonthsUnits.reduce((acc, u) => acc + u, 0);
  return round1(total / pastMonthsUnits.length);
}

export function computeElectricitySlabTariff(units: number): {
  fixedChargeInr: number;
  energyChargeInr: number;
  totalCostInr: number;
  slabBreakdown: SlabChargeBreakdown[];
  distanceToNextSlab: DistanceToNextSlab;
} {
  const safeUnits = Math.max(0, units);
  const { fixedChargeInr, slabs } = ENGINE_CONFIG.electricityTariff;
  const slabBreakdown: SlabChargeBreakdown[] = [];

  let energyCharge = 0;
  let currentSlabIndex = 0;

  for (let i = 0; i < slabs.length; i++) {
    const slab = slabs[i];
    const upper = slab.to ?? Number.POSITIVE_INFINITY;
    const unitsInSlab = Math.max(0, Math.min(safeUnits, upper) - slab.from);

    if (unitsInSlab > 0 || (i === 0 && safeUnits === 0)) {
      currentSlabIndex = i;
    }

    const amountInr = round2(unitsInSlab * slab.rateInr);
    energyCharge += amountInr;

    if (unitsInSlab > 0 || i === 0) {
      slabBreakdown.push({
        label: slab.label,
        fromUnit: slab.from,
        toUnit: slab.to,
        unitsInSlab: round2(unitsInSlab),
        rateInr: slab.rateInr,
        amountInr,
      });
    }
  }

  const currentSlab = slabs[currentSlabIndex];
  const nextSlab = slabs[currentSlabIndex + 1] ?? null;

  let distanceToNextSlab: DistanceToNextSlab;
  if (nextSlab && currentSlab.to !== null) {
    const unitsToNext = round1(Math.max(0, currentSlab.to - safeUnits));
    const slabWidth = currentSlab.to - currentSlab.from;
    const progressPct = Math.min(
      100,
      Math.max(0, Math.round(((safeUnits - currentSlab.from) / slabWidth) * 100)),
    );
    distanceToNextSlab = {
      currentSlabLabel: currentSlab.label,
      nextSlabLabel: nextSlab.label,
      unitsToNextSlab: unitsToNext,
      nextSlabRateInr: nextSlab.rateInr,
      progressInCurrentSlabPct: progressPct,
      message: `${unitsToNext} kWh away from ${nextSlab.label} (₹${nextSlab.rateInr.toFixed(2)}/kWh).`,
    };
  } else {
    distanceToNextSlab = {
      currentSlabLabel: currentSlab.label,
      nextSlabLabel: null,
      unitsToNextSlab: null,
      nextSlabRateInr: null,
      progressInCurrentSlabPct: 100,
      message: `In highest tariff tier (${currentSlab.label} at ₹${currentSlab.rateInr.toFixed(2)}/kWh).`,
    };
  }

  const roundedEnergy = round2(energyCharge);
  return {
    fixedChargeInr,
    energyChargeInr: roundedEnergy,
    totalCostInr: round2(fixedChargeInr + roundedEnergy),
    slabBreakdown,
    distanceToNextSlab,
  };
}

export function computeFootprintAndSavings(
  unitsConsumed: number,
  baselineUnits: number,
  utility: UtilityType = 'electricity',
): FootprintResult {
  const safeUnits = Math.max(0, unitsConsumed);
  const safeBaseline = Math.max(0, baselineUnits);
  const emissionFactor = ENGINE_CONFIG.emissionFactorsKgPerUnit[utility];
  const unit = ENGINE_CONFIG.defaultUnits[utility];

  const currentTariff = computeElectricitySlabTariff(safeUnits);
  const baselineTariff = computeElectricitySlabTariff(safeBaseline);

  const co2eKg = round2(safeUnits * emissionFactor);
  const baselineCo2eKg = round2(safeBaseline * emissionFactor);

  const unitsSaved = round1(safeBaseline - safeUnits);
  const reductionPct =
    safeBaseline > 0 ? round1(((safeBaseline - safeUnits) / safeBaseline) * 100) : 0;
  const rupeesSaved = round2(baselineTariff.totalCostInr - currentTariff.totalCostInr);
  const co2eSavedKg = round2(baselineCo2eKg - co2eKg);

  return {
    utility,
    unitsConsumed: safeUnits,
    unit,
    emissionFactorKgPerUnit: emissionFactor,
    co2eKg,
    fixedChargeInr: currentTariff.fixedChargeInr,
    energyChargeInr: currentTariff.energyChargeInr,
    computedCostInr: currentTariff.totalCostInr,
    slabBreakdown: currentTariff.slabBreakdown,
    distanceToNextSlab: currentTariff.distanceToNextSlab,
    baselineUnits: safeBaseline,
    baselineCostInr: baselineTariff.totalCostInr,
    baselineCo2eKg,
    unitsSaved,
    reductionPct,
    rupeesSaved,
    co2eSavedKg,
  };
}

export function computeCreditsForBill(params: {
  verdict: VerificationVerdict;
  reductionPct: number;
  co2eSavedKg: number;
  alreadyAwardedForPeriod: boolean;
  creditsAwardedToday: number;
}): CreditCalculationResult {
  const { maxCreditsPerPeriod, maxCreditsPerDay, kgCo2ePerCredit } = ENGINE_CONFIG.credits;
  const dailyRemainingCap = Math.max(0, maxCreditsPerDay - params.creditsAwardedToday);

  if (params.verdict === 'rejected') {
    return {
      eligible: false,
      creditsAwarded: 0,
      reason: 'Rejected bills do not earn credits.',
      capApplied: false,
      maxCreditsPerPeriod,
      dailyRemainingCap,
    };
  }

  if (params.verdict === 'flagged') {
    return {
      eligible: false,
      creditsAwarded: 0,
      reason: 'Bill is flagged under V8 (>50% drop vs baseline) and held without credits.',
      capApplied: false,
      maxCreditsPerPeriod,
      dailyRemainingCap,
    };
  }

  if (params.alreadyAwardedForPeriod) {
    return {
      eligible: false,
      creditsAwarded: 0,
      reason: 'Credits were already issued for this household and billing period.',
      capApplied: false,
      maxCreditsPerPeriod,
      dailyRemainingCap,
    };
  }

  if (params.reductionPct <= 0 || params.co2eSavedKg <= 0) {
    return {
      eligible: false,
      creditsAwarded: 0,
      reason: 'Credits require a verified reduction below your baseline.',
      capApplied: false,
      maxCreditsPerPeriod,
      dailyRemainingCap,
    };
  }

  const rawCredits = Math.max(1, Math.floor(params.co2eSavedKg / kgCo2ePerCredit));
  const cappedByPeriod = Math.min(rawCredits, maxCreditsPerPeriod);
  const creditsAwarded = Math.min(cappedByPeriod, dailyRemainingCap);
  const capApplied = creditsAwarded < rawCredits;

  return {
    eligible: creditsAwarded > 0,
    creditsAwarded,
    reason:
      creditsAwarded > 0
        ? `Awarded ${creditsAwarded} Green Credits for saving ${params.co2eSavedKg.toFixed(1)} kg CO2e (1 credit per ${kgCo2ePerCredit} kg CO2e saved).`
        : 'Daily credit cap reached for today.',
    capApplied,
    maxCreditsPerPeriod,
    dailyRemainingCap: Math.max(0, dailyRemainingCap - creditsAwarded),
  };
}

export function buildCoachComputedFacts(params: {
  householdName: string;
  flatSize: FlatSize;
  footprint: FootprintResult;
  peerMedianReductionPct: number;
  userRank: number | null;
  totalPeers: number;
}): CoachComputedFacts {
  const { footprint } = params;
  const activeSlabRate =
    footprint.slabBreakdown[footprint.slabBreakdown.length - 1]?.rateInr ?? 5.2;

  const makeRange = (minKwh: number, maxKwh: number): string => {
    const minInr = Math.round(minKwh * activeSlabRate);
    const maxInr = Math.round(maxKwh * activeSlabRate);
    return `₹${minInr}–₹${maxInr} / mo (${minKwh}–${maxKwh} kWh)`;
  };

  const tipOptions: CoachTipOption[] = [
    {
      id: 'cooling_setpoint',
      category: 'Cooling & AC Setpoint',
      effort: 'Low',
      saving_range: makeRange(22, 34),
      fallback_text: `Raise your AC thermostat from 22°C to 24°C and run ceiling fans on medium; at your current ${footprint.distanceToNextSlab.currentSlabLabel} rate, this trims peak compressor draw effortlessly.`,
    },
    {
      id: 'standby_loads',
      category: 'Standby & Phantom Loads',
      effort: 'Low',
      saving_range: makeRange(10, 18),
      fallback_text: `Switch off Wi-Fi routers, set-top boxes, and microwave standby strips overnight using a smart power strip to cut continuous 24-hour phantom load.`,
    },
    {
      id: 'water_heater_laundry',
      category: 'Geyser & Cold-Wash Timing',
      effort: 'Medium',
      saving_range: makeRange(16, 26),
      fallback_text: `Set your storage water heater timer to 20 minutes before morning showers and shift washing machine cycles to cold-water mode to protect your ${footprint.distanceToNextSlab.currentSlabLabel} margin.`,
    },
  ];

  return {
    householdName: params.householdName,
    flatSize: params.flatSize,
    unitsConsumed: footprint.unitsConsumed,
    baselineUnits: footprint.baselineUnits,
    reductionPct: footprint.reductionPct,
    co2eKg: footprint.co2eKg,
    co2eSavedKg: footprint.co2eSavedKg,
    computedCostInr: footprint.computedCostInr,
    rupeesSaved: footprint.rupeesSaved,
    currentSlabLabel: footprint.distanceToNextSlab.currentSlabLabel,
    distanceToNextSlabText: footprint.distanceToNextSlab.message,
    peerMedianReductionPct: params.peerMedianReductionPct,
    userRank: params.userRank,
    totalPeers: params.totalPeers,
    tipOptions,
  };
}
