import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';
import {
  buildCoachComputedFacts,
  computeBaselineAverage,
  computeCreditsForBill,
  computeFootprintAndSavings,
} from '../engine/footprint.ts';
import { verifyBillSubmission } from '../engine/verification.ts';
import type {
  BillRecord,
  CoachComputedFacts,
  CreditCalculationResult,
  DocumentType,
  FlatSize,
  HouseholdProfile,
  LeaderboardEntry,
  RewardOffer,
  SocietyAggregate,
  UtilityType,
  VerificationCheck,
  VerificationResult,
  VerificationVerdict,
  VoucherRedemption,
} from '../shared/types.ts';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'wattwise.db');
const DEFAULT_HOUSEHOLD_ID = 'hh-maple-5a';

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!dbInstance) {
    dbInstance = new Database(DB_PATH);
    dbInstance.pragma('journal_mode = WAL');
    dbInstance.pragma('foreign_keys = ON');
    initSchema(dbInstance);
    seedIfEmpty(dbInstance);
  }
  return dbInstance;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS households (
      id TEXT PRIMARY KEY,
      nickname TEXT NOT NULL,
      flat_number TEXT NOT NULL,
      flat_size TEXT NOT NULL,
      meter_number TEXT NOT NULL,
      credit_balance INTEGER NOT NULL DEFAULT 0,
      baseline_units REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS past_months (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL,
      month_label TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      units_consumed REAL NOT NULL,
      utility TEXT NOT NULL DEFAULT 'electricity',
      FOREIGN KEY (household_id) REFERENCES households(id)
    );

    CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL,
      utility TEXT NOT NULL,
      document_type TEXT NOT NULL,
      billing_period_start TEXT NOT NULL,
      billing_period_end TEXT NOT NULL,
      previous_reading REAL NOT NULL,
      current_reading REAL NOT NULL,
      units_consumed REAL NOT NULL,
      unit TEXT NOT NULL,
      amount_due REAL NOT NULL,
      meter_number TEXT NOT NULL,
      verdict TEXT NOT NULL,
      reasons_json TEXT NOT NULL,
      checks_json TEXT NOT NULL,
      footprint_json TEXT NOT NULL,
      credits_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (household_id) REFERENCES households(id)
    );

    CREATE TABLE IF NOT EXISTS credit_ledger (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL,
      bill_id TEXT,
      period_key TEXT NOT NULL,
      credits_delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (household_id, period_key)
    );

    CREATE TABLE IF NOT EXISTS peers (
      id TEXT PRIMARY KEY,
      nickname TEXT NOT NULL,
      flat_size TEXT NOT NULL,
      reduction_pct REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY,
      partner_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      credit_cost INTEGER NOT NULL,
      value_label TEXT NOT NULL,
      terms TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS redemptions (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL,
      offer_id TEXT NOT NULL,
      partner_name TEXT NOT NULL,
      offer_title TEXT NOT NULL,
      credit_cost INTEGER NOT NULL,
      voucher_code TEXT NOT NULL,
      redeemed_at TEXT NOT NULL,
      FOREIGN KEY (household_id) REFERENCES households(id),
      FOREIGN KEY (offer_id) REFERENCES offers(id)
    );
  `);
}

function seedIfEmpty(db: Database.Database): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM households').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const seedTx = db.transaction(() => {
    const pastMonths = [
      { id: 'pm-1', monthLabel: 'May 2026', start: '2026-05-01', end: '2026-05-31', units: 342 },
      { id: 'pm-2', monthLabel: 'Jun 2026', start: '2026-06-01', end: '2026-06-30', units: 318 },
      { id: 'pm-3', monthLabel: 'Jul 2026', start: '2026-07-01', end: '2026-07-31', units: 335 },
      { id: 'pm-4', monthLabel: 'Aug 2026', start: '2026-08-01', end: '2026-08-31', units: 308 },
      { id: 'pm-5', monthLabel: 'Sep 2026', start: '2026-09-01', end: '2026-09-30', units: 312 },
      { id: 'pm-6', monthLabel: 'Oct 2026', start: '2026-10-01', end: '2026-10-31', units: 305 },
    ];
    const baseline = computeBaselineAverage(pastMonths.map((m) => m.units)); // 320.0

    db.prepare(
      `INSERT INTO households (id, nickname, flat_number, flat_size, meter_number, credit_balance, baseline_units)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(DEFAULT_HOUSEHOLD_ID, 'Maple 5A (You)', '5A', '2BHK', 'KA-BES-492018', 12, baseline);

    const insertMonth = db.prepare(
      `INSERT INTO past_months (id, household_id, month_label, period_start, period_end, units_consumed, utility)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const m of pastMonths) {
      insertMonth.run(m.id, DEFAULT_HOUSEHOLD_ID, m.monthLabel, m.start, m.end, m.units, 'electricity');
    }

    const seededPeers: Array<{ id: string; nickname: string; flatSize: FlatSize; reductionPct: number }> = [
      { id: 'peer-1', nickname: 'Banyan Terrace 4B', flatSize: '2BHK', reductionPct: 28.4 },
      { id: 'peer-2', nickname: 'Neem Courtyard 2A', flatSize: '3BHK', reductionPct: 24.1 },
      { id: 'peer-3', nickname: 'Teak Loft 7C', flatSize: '2BHK', reductionPct: 21.6 },
      { id: 'peer-4', nickname: 'Cedar Wing 3D', flatSize: '1BHK', reductionPct: 19.2 },
      { id: 'peer-5', nickname: 'Ashoka Studio 1B', flatSize: '1BHK', reductionPct: 17.5 },
      { id: 'peer-6', nickname: 'Gulmohar 6A', flatSize: '3BHK', reductionPct: 15.8 },
      { id: 'peer-7', nickname: 'Sandalwood 8B', flatSize: '2BHK', reductionPct: 13.4 },
      { id: 'peer-8', nickname: 'Bamboo Walk 5C', flatSize: '2BHK', reductionPct: 11.0 },
      { id: 'peer-9', nickname: 'Jacaranda 4D', flatSize: '3BHK', reductionPct: 8.7 },
      { id: 'peer-10', nickname: 'Laburnum 2C', flatSize: '4BHK', reductionPct: 5.3 },
      { id: 'peer-11', nickname: 'Cassia Corner 1A', flatSize: '2BHK', reductionPct: 2.1 },
      { id: 'peer-12', nickname: 'Peepal Court 9A', flatSize: '3BHK', reductionPct: -3.4 },
    ];
    const insertPeer = db.prepare(
      `INSERT INTO peers (id, nickname, flat_size, reduction_pct) VALUES (?, ?, ?, ?)`,
    );
    for (const p of seededPeers) {
      insertPeer.run(p.id, p.nickname, p.flatSize, p.reductionPct);
    }

    const seededOffers: RewardOffer[] = [
      {
        id: 'offer-grocer',
        partnerName: 'Sahyadri Harvest Co-op',
        title: '₹250 Organic Pantry Voucher',
        description: 'Redeemable on zero-packaging staples, seasonal produce, and cold-pressed oils at the weekend society market.',
        category: 'Groceries',
        creditCost: 10,
        valueLabel: '₹250 value',
        terms: 'Valid 60 days · Minimum basket ₹600',
      },
      {
        id: 'offer-metro',
        partnerName: 'Namma Metro Transit',
        title: '₹300 Smart Card Top-Up',
        description: 'Instant commuter transit pass credit for metro rail and feeder electric shuttle rides.',
        category: 'Transit',
        creditCost: 12,
        valueLabel: '₹300 value',
        terms: 'Valid 90 days · Single smart-card load',
      },
      {
        id: 'offer-plugs',
        partnerName: 'VoltGuard Home',
        title: 'Smart Energy Monitor Plug',
        description: 'Wi-Fi metering plug with scheduled standby shutoff for geysers, routers, and entertainment rigs.',
        category: 'Hardware',
        creditCost: 22,
        valueLabel: '₹899 off',
        terms: 'Valid 45 days · Free lobby drop-off',
      },
      {
        id: 'offer-ev',
        partnerName: 'VoltRide Neighborhood',
        title: '120 Mins Shared EV Scooter Pass',
        description: 'Zero-tailpipe neighborhood scooter minutes unlocked at both north and south apartment gates.',
        category: 'Mobility',
        creditCost: 18,
        valueLabel: '120 mins',
        terms: 'Valid 30 days · Helmet included at dock',
      },
      {
        id: 'offer-solar',
        partnerName: 'SunGrid Rooftop',
        title: '₹1,200 Balcony Solar Kit Credit',
        description: 'Discount toward a plug-and-play micro-inverter balcony solar panel approved by society RWA.',
        category: 'Clean Energy',
        creditCost: 35,
        valueLabel: '₹1,200 off',
        terms: 'Valid 120 days · Includes bracket survey',
      },
    ];
    const insertOffer = db.prepare(
      `INSERT INTO offers (id, partner_name, title, description, category, credit_cost, value_label, terms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const o of seededOffers) {
      insertOffer.run(o.id, o.partnerName, o.title, o.description, o.category, o.creditCost, o.valueLabel, o.terms);
    }
  });

  seedTx();
}

export function resetDemoDatabase(): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM redemptions').run();
    db.prepare('DELETE FROM credit_ledger').run();
    db.prepare('DELETE FROM bills').run();
    db.prepare('DELETE FROM past_months').run();
    db.prepare('DELETE FROM peers').run();
    db.prepare('DELETE FROM offers').run();
    db.prepare('DELETE FROM households').run();
  });
  tx();
  seedIfEmpty(db);
}

export function getHouseholdProfile(householdId = DEFAULT_HOUSEHOLD_ID): HouseholdProfile {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, nickname, flat_number, flat_size, meter_number, credit_balance, baseline_units
       FROM households WHERE id = ?`,
    )
    .get(householdId) as {
    id: string;
    nickname: string;
    flat_number: string;
    flat_size: FlatSize;
    meter_number: string;
    credit_balance: number;
    baseline_units: number;
  };

  const monthRows = db
    .prepare(
      `SELECT month_label, period_start, period_end, units_consumed, utility
       FROM past_months WHERE household_id = ? ORDER BY period_start ASC`,
    )
    .all(householdId) as Array<{
    month_label: string;
    period_start: string;
    period_end: string;
    units_consumed: number;
    utility: UtilityType;
  }>;

  const computedBaseline =
    monthRows.length > 0
      ? computeBaselineAverage(monthRows.map((m) => m.units_consumed))
      : row.baseline_units;

  return {
    id: row.id,
    nickname: row.nickname,
    flatNumber: row.flat_number,
    flatSize: row.flat_size,
    meterNumber: row.meter_number,
    creditBalance: row.credit_balance,
    baselineUnits: computedBaseline,
    pastMonths: monthRows.map((m) => ({
      monthLabel: m.month_label,
      periodStart: m.period_start,
      periodEnd: m.period_end,
      unitsConsumed: m.units_consumed,
      utility: m.utility,
    })),
  };
}

export function listBills(householdId = DEFAULT_HOUSEHOLD_ID): BillRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM bills WHERE household_id = ? ORDER BY created_at DESC`,
    )
    .all(householdId) as Array<{
    id: string;
    household_id: string;
    utility: UtilityType;
    document_type: DocumentType;
    billing_period_start: string;
    billing_period_end: string;
    previous_reading: number;
    current_reading: number;
    units_consumed: number;
    unit: string;
    amount_due: number;
    meter_number: string;
    verdict: VerificationVerdict;
    reasons_json: string;
    checks_json: string;
    footprint_json: string;
    credits_awarded: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    householdId: r.household_id,
    utility: r.utility,
    documentType: r.document_type,
    billingPeriodStart: r.billing_period_start,
    billingPeriodEnd: r.billing_period_end,
    previousReading: r.previous_reading,
    currentReading: r.current_reading,
    unitsConsumed: r.units_consumed,
    unit: r.unit,
    amountDue: r.amount_due,
    meterNumber: r.meter_number,
    verdict: r.verdict,
    reasons: JSON.parse(r.reasons_json) as string[],
    checks: JSON.parse(r.checks_json) as VerificationCheck[],
    footprint: JSON.parse(r.footprint_json),
    creditsAwarded: r.credits_awarded,
    createdAt: r.created_at,
  }));
}

export interface ConfirmBillInput {
  utility: UtilityType;
  document_type: DocumentType;
  billing_period_start: string;
  billing_period_end: string;
  previous_reading: number;
  current_reading: number;
  units_consumed: number;
  unit: string;
  amount_due: number;
  meter_number: string;
}

export function confirmAndProcessBill(
  input: ConfirmBillInput,
  householdId = DEFAULT_HOUSEHOLD_ID,
): {
  bill: BillRecord;
  verification: VerificationResult;
  creditResult: CreditCalculationResult;
  newCreditBalance: number;
} {
  const db = getDb();

  const tx = db.transaction(() => {
    const profile = getHouseholdProfile(householdId);
    const existingBills = listBills(householdId);

    const verification = verifyBillSubmission(
      {
        utility: input.utility,
        billing_period_start: input.billing_period_start,
        billing_period_end: input.billing_period_end,
        previous_reading: input.previous_reading,
        current_reading: input.current_reading,
        units_consumed: input.units_consumed,
      },
      {
        flatSize: profile.flatSize,
        baselineUnits: profile.baselineUnits,
        existingBills: existingBills.map((b) => ({
          id: b.id,
          utility: b.utility,
          billingPeriodStart: b.billingPeriodStart,
          billingPeriodEnd: b.billingPeriodEnd,
          verdict: b.verdict,
        })),
      },
    );

    const footprint = computeFootprintAndSavings(
      input.units_consumed,
      profile.baselineUnits,
      input.utility,
    );

    const periodKey = `${input.utility}:${input.billing_period_start}:${input.billing_period_end}`;
    const alreadyAwardedRow = db
      .prepare(
        `SELECT id FROM credit_ledger WHERE household_id = ? AND period_key = ?`,
      )
      .get(householdId, periodKey);

    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todayCreditsRow = db
      .prepare(
        `SELECT COALESCE(SUM(credits_delta), 0) as total
         FROM credit_ledger
         WHERE household_id = ? AND created_at LIKE ? AND credits_delta > 0`,
      )
      .get(householdId, `${todayPrefix}%`) as { total: number };

    const creditResult = computeCreditsForBill({
      verdict: verification.verdict,
      reductionPct: footprint.reductionPct,
      co2eSavedKg: footprint.co2eSavedKg,
      alreadyAwardedForPeriod: Boolean(alreadyAwardedRow),
      creditsAwardedToday: todayCreditsRow.total,
    });

    const billId = `bill-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO bills (
        id, household_id, utility, document_type, billing_period_start, billing_period_end,
        previous_reading, current_reading, units_consumed, unit, amount_due, meter_number,
        verdict, reasons_json, checks_json, footprint_json, credits_awarded, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      billId,
      householdId,
      input.utility,
      input.document_type,
      input.billing_period_start,
      input.billing_period_end,
      input.previous_reading,
      input.current_reading,
      input.units_consumed,
      input.unit,
      input.amount_due,
      input.meter_number,
      verification.verdict,
      JSON.stringify(verification.reasons),
      JSON.stringify(verification.checks),
      JSON.stringify(footprint),
      creditResult.creditsAwarded,
      nowIso,
    );

    if (creditResult.creditsAwarded > 0) {
      db.prepare(
        `INSERT INTO credit_ledger (id, household_id, bill_id, period_key, credits_delta, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        `crd-${crypto.randomUUID().slice(0, 8)}`,
        householdId,
        billId,
        periodKey,
        creditResult.creditsAwarded,
        creditResult.reason,
        nowIso,
      );

      db.prepare(
        `UPDATE households SET credit_balance = credit_balance + ? WHERE id = ?`,
      ).run(creditResult.creditsAwarded, householdId);
    }

    const updatedHousehold = db
      .prepare(`SELECT credit_balance FROM households WHERE id = ?`)
      .get(householdId) as { credit_balance: number };

    const bill: BillRecord = {
      id: billId,
      householdId,
      utility: input.utility,
      documentType: input.document_type,
      billingPeriodStart: input.billing_period_start,
      billingPeriodEnd: input.billing_period_end,
      previousReading: input.previous_reading,
      currentReading: input.current_reading,
      unitsConsumed: input.units_consumed,
      unit: input.unit,
      amountDue: input.amount_due,
      meterNumber: input.meter_number,
      verdict: verification.verdict,
      reasons: verification.reasons,
      checks: verification.checks,
      footprint,
      creditsAwarded: creditResult.creditsAwarded,
      createdAt: nowIso,
    };

    return {
      bill,
      verification,
      creditResult,
      newCreditBalance: updatedHousehold.credit_balance,
    };
  });

  return tx();
}

export function getLeaderboard(householdId = DEFAULT_HOUSEHOLD_ID): {
  entries: LeaderboardEntry[];
  userIncluded: boolean;
  userRank: number | null;
  peerMedianReductionPct: number;
} {
  const db = getDb();
  const peers = db
    .prepare(`SELECT id, nickname, flat_size, reduction_pct FROM peers`)
    .all() as Array<{
    id: string;
    nickname: string;
    flat_size: FlatSize;
    reduction_pct: number;
  }>;

  const profile = getHouseholdProfile(householdId);
  const latestAccepted = listBills(householdId).find((b) => b.verdict === 'accepted');

  const rawEntries: Array<{
    id: string;
    nickname: string;
    flatSize: FlatSize;
    reductionPct: number;
    isCurrentUser: boolean;
  }> = peers.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    flatSize: p.flat_size,
    reductionPct: p.reduction_pct,
    isCurrentUser: false,
  }));

  if (latestAccepted) {
    rawEntries.push({
      id: profile.id,
      nickname: profile.nickname,
      flatSize: profile.flatSize,
      reductionPct: latestAccepted.footprint.reductionPct,
      isCurrentUser: true,
    });
  }

  rawEntries.sort((a, b) => b.reductionPct - a.reductionPct);

  const entries: LeaderboardEntry[] = rawEntries.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  const sortedPeerValues = peers.map((p) => p.reduction_pct).sort((a, b) => a - b);
  const mid = Math.floor(sortedPeerValues.length / 2);
  const peerMedianReductionPct =
    sortedPeerValues.length % 2 === 0
      ? Number(((sortedPeerValues[mid - 1] + sortedPeerValues[mid]) / 2).toFixed(1))
      : sortedPeerValues[mid];

  const userEntry = entries.find((e) => e.isCurrentUser);
  return {
    entries,
    userIncluded: Boolean(userEntry),
    userRank: userEntry ? userEntry.rank : null,
    peerMedianReductionPct,
  };
}

export function getCoachFactsForHousehold(householdId = DEFAULT_HOUSEHOLD_ID): CoachComputedFacts {
  const profile = getHouseholdProfile(householdId);
  const bills = listBills(householdId);
  const activeBill = bills.find((b) => b.verdict === 'accepted') ?? bills[0] ?? null;

  const footprint = activeBill
    ? activeBill.footprint
    : computeFootprintAndSavings(profile.baselineUnits, profile.baselineUnits, 'electricity');

  const lb = getLeaderboard(householdId);

  return buildCoachComputedFacts({
    householdName: profile.nickname,
    flatSize: profile.flatSize,
    footprint,
    peerMedianReductionPct: lb.peerMedianReductionPct,
    userRank: lb.userRank,
    totalPeers: lb.entries.length,
  });
}

export function listOffers(): RewardOffer[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM offers ORDER BY credit_cost ASC`)
    .all() as Array<{
    id: string;
    partner_name: string;
    title: string;
    description: string;
    category: string;
    credit_cost: number;
    value_label: string;
    terms: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    partnerName: r.partner_name,
    title: r.title,
    description: r.description,
    category: r.category,
    creditCost: r.credit_cost,
    valueLabel: r.value_label,
    terms: r.terms,
  }));
}

export function listRedemptions(householdId = DEFAULT_HOUSEHOLD_ID): VoucherRedemption[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM redemptions WHERE household_id = ? ORDER BY redeemed_at DESC`,
    )
    .all(householdId) as Array<{
    id: string;
    offer_id: string;
    partner_name: string;
    offer_title: string;
    credit_cost: number;
    voucher_code: string;
    redeemed_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    offerId: r.offer_id,
    partnerName: r.partner_name,
    offerTitle: r.offer_title,
    creditCost: r.credit_cost,
    voucherCode: r.voucher_code,
    redeemedAt: r.redeemed_at,
  }));
}

export function redeemOfferTransaction(
  offerId: string,
  householdId = DEFAULT_HOUSEHOLD_ID,
): { redemption: VoucherRedemption; newCreditBalance: number } {
  const db = getDb();

  const tx = db.transaction(() => {
    const offer = db
      .prepare(`SELECT * FROM offers WHERE id = ?`)
      .get(offerId) as
      | {
          id: string;
          partner_name: string;
          title: string;
          credit_cost: number;
        }
      | undefined;

    if (!offer) {
      throw new Error('OFFER_NOT_FOUND');
    }

    const updateRes = db
      .prepare(
        `UPDATE households
         SET credit_balance = credit_balance - ?
         WHERE id = ? AND credit_balance >= ?`,
      )
      .run(offer.credit_cost, householdId, offer.credit_cost);

    if (updateRes.changes !== 1) {
      throw new Error('INSUFFICIENT_CREDITS');
    }

    const voucherCode = `WW-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const redemptionId = `rdm-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO redemptions (
        id, household_id, offer_id, partner_name, offer_title, credit_cost, voucher_code, redeemed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      redemptionId,
      householdId,
      offer.id,
      offer.partner_name,
      offer.title,
      offer.credit_cost,
      voucherCode,
      nowIso,
    );

    db.prepare(
      `INSERT INTO credit_ledger (id, household_id, bill_id, period_key, credits_delta, reason, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?)`,
    ).run(
      `crd-${crypto.randomUUID().slice(0, 8)}`,
      householdId,
      `redeem:${redemptionId}`,
      -offer.credit_cost,
      `Redeemed ${offer.title}`,
      nowIso,
    );

    const updated = db
      .prepare(`SELECT credit_balance FROM households WHERE id = ?`)
      .get(householdId) as { credit_balance: number };

    return {
      redemption: {
        id: redemptionId,
        offerId: offer.id,
        partnerName: offer.partner_name,
        offerTitle: offer.title,
        creditCost: offer.credit_cost,
        voucherCode,
        redeemedAt: nowIso,
      },
      newCreditBalance: updated.credit_balance,
    };
  });

  return tx();
}

export function getSocietyAggregate(householdId = DEFAULT_HOUSEHOLD_ID): SocietyAggregate {
  const lb = getLeaderboard(householdId);
  const bills = listBills(householdId);
  const acceptedUserBill = bills.find((b) => b.verdict === 'accepted');

  const baseCo2eSaved = 1482.5;
  const userCo2eSaved = acceptedUserBill ? Math.max(0, acceptedUserBill.footprint.co2eSavedKg) : 0;
  const avgRed =
    lb.entries.length > 0
      ? Number(
          (
            lb.entries.reduce((acc, e) => acc + e.reductionPct, 0) / lb.entries.length
          ).toFixed(1),
        )
      : 0;

  return {
    societyName: 'Greenwood Enclave RWA',
    totalHouseholds: 64,
    participatingHouseholds: 42 + (lb.userIncluded ? 1 : 0),
    verifiedBillsThisMonth: 38 + (acceptedUserBill ? 1 : 0),
    totalCo2eSavedKg: Number((baseCo2eSaved + userCo2eSaved).toFixed(1)),
    averageReductionPct: avgRed,
    blocks: [
      { blockName: 'Maple & Banyan Wing', participatingCount: 16 + (lb.userIncluded ? 1 : 0), avgReductionPct: 16.4 },
      { blockName: 'Neem & Cedar Wing', participatingCount: 14, avgReductionPct: 14.1 },
      { blockName: 'Teak & Gulmohar Wing', participatingCount: 12, avgReductionPct: 12.8 },
    ],
  };
}
