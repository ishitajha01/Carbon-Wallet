> **Capstone demo update:** The default app now opens the community-metering demo, not the legacy bill-only WattWise flow. See [DEMO-WALKTHROUGH.md](DEMO-WALKTHROUGH.md) for startup, five-minute rehearsal and limitations. The existing bill-only implementation is kept for reference.

# WattWise (Carbon Wallet Demo)

A mobile-first household utility bill scanner, deterministic verification and carbon footprint engine, AI energy coach, fair peer leaderboard, and green rewards ledger built for apartment communities.

## End-to-End Flow

1. **Scan Bill:** Upload or capture a photo of an electricity bill (Water and Gas are modeled in the schema and shown as *Coming soon*), or choose one of the built-in **Instant Demo Bills** (including a real TSSPDCL domestic thermal receipt).
2. **Vision OCR & Manual Fallback:** Sends the bill image to a server-side Vision LLM (`ANTHROPIC_API_KEY` preferred when configured, or `GEMINI_API_KEY` via `@google/genai`). Validates strict JSON output against a Zod schema with per-field confidence scores (`0–1`), retries once on invalid JSON, and falls back to an editable manual-entry form or Demo OCR Mode when no live key/quota is available.
3. **Review & Confirm:** Displays extracted fields with confidence indicators so the resident can edit any value before clicking **Confirm & Verify Bill**. Nothing is saved without confirmation.
4. **Verification Engine (`src/engine/verification.ts`):** Pure, unit-tested rules returning `accepted`, `flagged`, or `rejected` with plain-language reasons:
   - **V1:** `current_reading >= previous_reading`
   - **V2:** Monthly consumption within plausible range for flat size (`1BHK`–`4BHK`)
   - **V3:** `units_consumed` matches `current_reading - previous_reading` within tolerance (`max(2, 2%)`)
   - **V6:** Duplicate or overlapping billing periods rejected
   - **V8:** Usage drop `> 50%` vs baseline flagged and held with `0` credits
5. **Footprint, Slab Tariff & Credits (`src/engine/footprint.ts`):** Pure deterministic functions compute `CO2e` (`0.82 kg CO2e/kWh`), progressive slab-based tariff cost + fixed charge, distance to the next tariff slab, `% reduction` vs the household's 6-month baseline (`320.0 kWh`), and idempotent, capped Green Credits (`1 credit / 4 kg CO2e saved`) awarded only on accepted reductions.
6. **AI Coach:** Receives only pre-computed engine facts (usage, slab position, baseline comparison, peer rank, and engine-calculated saving ranges) and returns 3 plain-language tips as strict JSON—never performing math, with automatic fallback to deterministic rule-based tips.
7. **Fair Leaderboard & Society Pulse:** Ranks 12 seeded households plus the current user (once a bill is accepted) strictly by `% reduction vs own baseline`—never raw consumption—alongside a seeded RWA Society Pulse aggregate view.
8. **Partner Rewards:** Redeems Green Credits for 5 seeded eco-partner offers inside an atomic SQLite transaction (`credit_balance >= cost`) that prevents negative balances and issues a unique voucher code (`WW-XXXX-YYYY`).

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Backend:** Express (`server.ts`), SQLite (`better-sqlite3`), Zod
- **AI / Vision:** `@google/genai` (Interactions API) & Anthropic Messages API (server-side only)
- **Testing:** Vitest (`src/engine/__tests__/engines.test.ts`, `src/server/__tests__/db.test.ts`)

## Getting Started

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` / `GEMINI_MODEL` (default `gemini-4-hydrogen`)
- `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` (default `claude-sonnet-4-5`, preferred when set)
- `LLM_PROVIDER` (optional override: `anthropic` or `gemini`)

> **Keyless Demo Mode:** All Instant Demo Bills, Verification Rules, Footprint & Slab Calculations, Rule-Based Coach, Leaderboard, and Rewards work out of the box even without API keys.

## Scripts

- `npm run dev` — Start Express + Vite dev server on port `3000`
- `npm test` — Run unit and database transaction tests with Vitest
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm run build` — Build production frontend bundle (`dist/`)
- `npm start` — Run Express production server

