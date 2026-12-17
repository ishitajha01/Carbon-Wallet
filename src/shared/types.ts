export type UtilityType = 'electricity' | 'water' | 'gas';

export type FlatSize = '1BHK' | '2BHK' | '3BHK' | '4BHK';

export type DocumentType =
  | 'electricity_bill'
  | 'water_bill'
  | 'gas_bill'
  | 'unknown';

export interface ExtractionConfidence {
  document_type: number;
  utility: number;
  billing_period_start: number;
  billing_period_end: number;
  previous_reading: number;
  current_reading: number;
  units_consumed: number;
  unit: number;
  amount_due: number;
  meter_number: number;
}

export interface ExtractedBillFields {
  document_type: DocumentType;
  utility: UtilityType;
  billing_period_start: string;
  billing_period_end: string;
  previous_reading: number;
  current_reading: number;
  units_consumed: number;
  unit: string;
  amount_due: number;
  meter_number: string;
  confidence: ExtractionConfidence;
}

export type VerificationVerdict = 'accepted' | 'flagged' | 'rejected';

export type VerificationRuleId = 'V1' | 'V2' | 'V3' | 'V6' | 'V8';

export interface VerificationCheck {
  rule: VerificationRuleId;
  label: string;
  status: 'pass' | 'flag' | 'reject';
  reason: string;
}

export interface VerificationResult {
  verdict: VerificationVerdict;
  reasons: string[];
  checks: VerificationCheck[];
}

export interface SlabChargeBreakdown {
  label: string;
  fromUnit: number;
  toUnit: number | null;
  unitsInSlab: number;
  rateInr: number;
  amountInr: number;
}

export interface DistanceToNextSlab {
  currentSlabLabel: string;
  nextSlabLabel: string | null;
  unitsToNextSlab: number | null;
  nextSlabRateInr: number | null;
  progressInCurrentSlabPct: number;
  message: string;
}

export interface FootprintResult {
  utility: UtilityType;
  unitsConsumed: number;
  unit: string;
  emissionFactorKgPerUnit: number;
  co2eKg: number;
  fixedChargeInr: number;
  energyChargeInr: number;
  computedCostInr: number;
  slabBreakdown: SlabChargeBreakdown[];
  distanceToNextSlab: DistanceToNextSlab;
  baselineUnits: number;
  baselineCostInr: number;
  baselineCo2eKg: number;
  unitsSaved: number;
  reductionPct: number;
  rupeesSaved: number;
  co2eSavedKg: number;
}

export interface CreditCalculationResult {
  eligible: boolean;
  creditsAwarded: number;
  reason: string;
  capApplied: boolean;
  maxCreditsPerPeriod: number;
  dailyRemainingCap: number;
}

export interface CoachTip {
  text: string;
  effort: 'Low' | 'Medium' | 'High';
  saving_range: string;
}

export interface CoachTipOption {
  id: string;
  category: string;
  effort: 'Low' | 'Medium' | 'High';
  saving_range: string;
  fallback_text: string;
}

export interface CoachComputedFacts {
  householdName: string;
  flatSize: FlatSize;
  unitsConsumed: number;
  baselineUnits: number;
  reductionPct: number;
  co2eKg: number;
  co2eSavedKg: number;
  computedCostInr: number;
  rupeesSaved: number;
  currentSlabLabel: string;
  distanceToNextSlabText: string;
  peerMedianReductionPct: number;
  userRank: number | null;
  totalPeers: number;
  tipOptions: CoachTipOption[];
}

export interface CoachResponse {
  tips: [CoachTip, CoachTip, CoachTip];
  source: 'llm' | 'rule_fallback';
  factsUsed: CoachComputedFacts;
}

export interface HouseholdProfile {
  id: string;
  nickname: string;
  flatNumber: string;
  flatSize: FlatSize;
  meterNumber: string;
  creditBalance: number;
  baselineUnits: number;
  pastMonths: Array<{
    monthLabel: string;
    periodStart: string;
    periodEnd: string;
    unitsConsumed: number;
    utility: UtilityType;
  }>;
}

export interface BillRecord {
  id: string;
  householdId: string;
  utility: UtilityType;
  documentType: DocumentType;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  unit: string;
  amountDue: number;
  meterNumber: string;
  verdict: VerificationVerdict;
  reasons: string[];
  checks: VerificationCheck[];
  footprint: FootprintResult;
  creditsAwarded: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  id: string;
  nickname: string;
  flatSize: FlatSize;
  reductionPct: number;
  isCurrentUser: boolean;
  rank: number;
}

export interface RewardOffer {
  id: string;
  partnerName: string;
  title: string;
  description: string;
  category: string;
  creditCost: number;
  valueLabel: string;
  terms: string;
}

export interface VoucherRedemption {
  id: string;
  offerId: string;
  partnerName: string;
  offerTitle: string;
  creditCost: number;
  voucherCode: string;
  redeemedAt: string;
}

export interface SocietyAggregate {
  societyName: string;
  totalHouseholds: number;
  participatingHouseholds: number;
  verifiedBillsThisMonth: number;
  totalCo2eSavedKg: number;
  averageReductionPct: number;
  blocks: Array<{
    blockName: string;
    participatingCount: number;
    avgReductionPct: number;
  }>;
}
