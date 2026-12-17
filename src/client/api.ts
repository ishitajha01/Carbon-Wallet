import type {
  BillRecord,
  CoachResponse,
  CreditCalculationResult,
  ExtractedBillFields,
  HouseholdProfile,
  LeaderboardEntry,
  RewardOffer,
  SocietyAggregate,
  VerificationResult,
  VoucherRedemption,
} from '../shared/types.ts';
import type { ConfirmBillInput } from '../server/db.ts';

export interface DashboardPayload {
  demoMode?: boolean;
  household: HouseholdProfile;
  bills: BillRecord[];
  leaderboardSummary: {
    userIncluded: boolean;
    userRank: number | null;
    totalPeers: number;
    peerMedianReductionPct: number;
  };
  society: SocietyAggregate;
}

export type ExtractApiResponse =
  | { ok: true; data: ExtractedBillFields; attempts: number; provider: string }
  | { ok: false; fallbackManual: true; demoMode?: boolean; error: string; attempts: number };

export interface ConfirmBillApiResponse {
  bill: BillRecord;
  verification: VerificationResult;
  creditResult: CreditCalculationResult;
  newCreditBalance: number;
}

export interface LeaderboardApiResponse {
  entries: LeaderboardEntry[];
  userIncluded: boolean;
  userRank: number | null;
  peerMedianReductionPct: number;
  society: SocietyAggregate;
}

export interface RewardsApiResponse {
  creditBalance: number;
  offers: RewardOffer[];
  redemptions: VoucherRedemption[];
}

export interface RedeemApiResponse {
  redemption: VoucherRedemption;
  newCreditBalance: number;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body as T;
}

export const api = {
  getDashboard: () => requestJson<DashboardPayload>('/api/dashboard'),

  extractBill: (imageDataUrl: string, samplePresetId?: string) =>
    requestJson<ExtractApiResponse>('/api/bills/extract', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl, samplePresetId }),
    }),

  confirmBill: (payload: ConfirmBillInput) =>
    requestJson<ConfirmBillApiResponse>('/api/bills/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCoachAdvice: () =>
    requestJson<CoachResponse>('/api/coach', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getLeaderboard: () => requestJson<LeaderboardApiResponse>('/api/leaderboard'),

  getRewards: () => requestJson<RewardsApiResponse>('/api/rewards'),

  redeemOffer: (offerId: string) =>
    requestJson<RedeemApiResponse>('/api/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ offerId }),
    }),

  resetDemo: () =>
    requestJson<{ ok: boolean }>('/api/demo/reset', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
