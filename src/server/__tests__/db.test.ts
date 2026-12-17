import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tempDbPath = path.join(os.tmpdir(), `wattwise-test-${Date.now()}.db`);
process.env.DB_PATH = tempDbPath;

let dbModule: typeof import('../db.ts');

beforeAll(async () => {
  dbModule = await import('../db.ts');
  dbModule.getDb();
});

afterAll(() => {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
  if (fs.existsSync(`${tempDbPath}-wal`)) {
    fs.unlinkSync(`${tempDbPath}-wal`);
  }
  if (fs.existsSync(`${tempDbPath}-shm`)) {
    fs.unlinkSync(`${tempDbPath}-shm`);
  }
});

describe('SQLite Transactions, Idempotency & Rewards Guard', () => {
  it('awards credits once for accepted bill and prevents duplicate period claims (V6)', () => {
    dbModule.resetDemoDatabase();
    const initial = dbModule.getHouseholdProfile();
    expect(initial.creditBalance).toBe(12);

    const first = dbModule.confirmAndProcessBill({
      utility: 'electricity',
      document_type: 'electricity_bill',
      billing_period_start: '2026-11-01',
      billing_period_end: '2026-11-30',
      previous_reading: 4120,
      current_reading: 4368,
      units_consumed: 248,
      unit: 'kWh',
      amount_due: 1285.8,
      meter_number: 'KA-BES-492018',
    });

    expect(first.verification.verdict).toBe('accepted');
    expect(first.creditResult.creditsAwarded).toBe(14);
    expect(first.newCreditBalance).toBe(26);

    // Submitting overlapping period again is rejected by V6 with 0 credits
    const duplicate = dbModule.confirmAndProcessBill({
      utility: 'electricity',
      document_type: 'electricity_bill',
      billing_period_start: '2026-11-01',
      billing_period_end: '2026-11-30',
      previous_reading: 4120,
      current_reading: 4368,
      units_consumed: 248,
      unit: 'kWh',
      amount_due: 1285.8,
      meter_number: 'KA-BES-492018',
    });

    expect(duplicate.verification.verdict).toBe('rejected');
    expect(duplicate.creditResult.creditsAwarded).toBe(0);
    expect(duplicate.newCreditBalance).toBe(26);
  });

  it('redeems offer atomically and blocks overdraft below zero', () => {
    dbModule.resetDemoDatabase(); // balance = 12
    const offers = dbModule.listOffers();
    const grocerOffer = offers.find((o) => o.creditCost === 10)!;
    const solarOffer = offers.find((o) => o.creditCost === 35)!;

    const redeemed = dbModule.redeemOfferTransaction(grocerOffer.id);
    expect(redeemed.newCreditBalance).toBe(2);
    expect(redeemed.redemption.voucherCode).toMatch(/^WW-[A-F0-9]{4}-[A-F0-9]{4}$/);

    // Attempting to redeem 35-credit offer with balance 2 must throw and keep balance at 2
    expect(() => dbModule.redeemOfferTransaction(solarOffer.id)).toThrow('INSUFFICIENT_CREDITS');
    expect(dbModule.getHouseholdProfile().creditBalance).toBe(2);
  });
});
