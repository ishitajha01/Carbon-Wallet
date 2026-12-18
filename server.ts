import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import meterDemoRoutes from './src/server/meterDemoRoutes.ts';
import { ConfirmBillPayloadSchema } from './src/shared/schemas.ts';
import {
  confirmAndProcessBill,
  getCoachFactsForHousehold,
  getDb,
  getHouseholdProfile,
  getLeaderboard,
  getSocietyAggregate,
  listBills,
  listOffers,
  listRedemptions,
  redeemOfferTransaction,
  resetDemoDatabase,
} from './src/server/db.ts';
import { extractBillWithRetry, generateCoachAdvice, isDemoMode } from './src/server/llm.ts';

const PORT = Number(process.env.PORT) || 3000;

const ExtractRequestSchema = z.object({
  imageDataUrl: z.string().min(20).max(12_000_000),
  samplePresetId: z.string().max(64).optional(),
});

const RedeemRequestSchema = z.object({
  offerId: z.string().min(1).max(64),
});

async function startServer() {
  // Initialize SQLite DB and seed data on boot
  getDb();

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/meter-demo', meterDemoRoutes);

  // Dashboard & Household state
  app.get('/api/dashboard', (_req, res) => {
    try {
      const household = getHouseholdProfile();
      const bills = listBills();
      const leaderboard = getLeaderboard();
      const society = getSocietyAggregate();
      res.json({
        demoMode: isDemoMode(),
        household,
        bills,
        leaderboardSummary: {
          userIncluded: leaderboard.userIncluded,
          userRank: leaderboard.userRank,
          totalPeers: leaderboard.entries.length,
          peerMedianReductionPct: leaderboard.peerMedianReductionPct,
        },
        society,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load dashboard' });
    }
  });

  // Extract bill fields via Vision LLM (stateless; nothing saved until confirmation)
  app.post('/api/bills/extract', async (req, res) => {
    const parsedBody = ExtractRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: 'Invalid image payload.' });
      return;
    }

    const match = parsedBody.data.imageDataUrl.match(
      /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/,
    );
    if (!match) {
      res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPEG, or WebP.' });
      return;
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2];

    const result = await extractBillWithRetry({
      base64Data,
      mimeType,
      samplePresetId: parsedBody.data.samplePresetId,
    });
    res.json(result);
  });

  // Confirm reviewed/manual bill -> run verification engine, footprint engine, award credits, save to DB
  app.post('/api/bills/confirm', (req, res) => {
    const parsed = ConfirmBillPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed on bill fields.',
        issues: parsed.error.issues,
      });
      return;
    }

    try {
      const outcome = confirmAndProcessBill(parsed.data);
      res.json(outcome);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to verify and save bill.',
      });
    }
  });

  // AI Coach tips (computed facts only -> LLM wording with rule fallback)
  app.post('/api/coach', async (_req, res) => {
    try {
      const facts = getCoachFactsForHousehold();
      const response = await generateCoachAdvice(facts);
      res.json(response);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate coaching tips.',
      });
    }
  });

  // Fair peer leaderboard + society aggregate
  app.get('/api/leaderboard', (_req, res) => {
    try {
      const leaderboard = getLeaderboard();
      const society = getSocietyAggregate();
      res.json({ ...leaderboard, society });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load leaderboard.',
      });
    }
  });

  // Rewards catalog & redeemed vouchers
  app.get('/api/rewards', (_req, res) => {
    try {
      const household = getHouseholdProfile();
      const offers = listOffers();
      const redemptions = listRedemptions();
      res.json({
        creditBalance: household.creditBalance,
        offers,
        redemptions,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load rewards.',
      });
    }
  });

  // Redeem partner offer in atomic DB transaction
  app.post('/api/rewards/redeem', (req, res) => {
    const parsed = RedeemRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid offerId.' });
      return;
    }

    try {
      const result = redeemOfferTransaction(parsed.data.offerId);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Redemption failed';
      if (msg === 'OFFER_NOT_FOUND') {
        res.status(404).json({ error: 'Partner offer not found.' });
        return;
      }
      if (msg === 'INSUFFICIENT_CREDITS') {
        res.status(409).json({ error: 'Insufficient Green Credits for this offer.' });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  // Reset demo data cleanly for repeat walkthroughs
  app.post('/api/demo/reset', (_req, res) => {
    try {
      resetDemoDatabase();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to reset demo data.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));

  if (isProd) {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    console.log(`Carbon Wallet server listening on http://localhost:${PORT}`);
  });
}

startServer();

