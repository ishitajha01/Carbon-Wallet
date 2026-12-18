# Carbon Wallet — December 19 capstone demonstration

## Launch on Windows (PowerShell)

From the project folder on the feature branch:

```powershell
git pull --ff-only
npm.cmd run dev
```

Open http://localhost:3000. If dependencies are not installed, use `npm.cmd install --legacy-peer-deps` first. For a no-internet rehearsal after installation, run `npm.cmd run build`, then set `$env:NODE_ENV = 'production'` and run `npm.cmd run dev`. The core demo requires neither external LLM keys nor internet access; fonts fall back locally if unavailable. The server listens on loopback by default.

## Five-minute walkthrough

1. **Home (45s):** Choose Ishita, Greenwood Enclave. Point out the synthetic electricity feed: daily actual vs frozen expected readings, latest timestamp, estimated bill and carbon impact, provisional score and pending points. Water and gas are explicitly not connected.
2. **Analytics (45s):** Show signed actual vs expected totals, observed emissions and completeness. Edit the December 17 reading from 8.2 to 8.1 kWh, then save. The chart, aggregate metrics and score respond; reload the app to demonstrate persistence. Hover over the leaf to reveal the score, then click it to inspect the four weighted score components. Hover or tap chart bars to inspect each day.
3. **Coach (60s):** Choose Occupied, then create the seven-day appliance challenge. Use the calculator sliders to change appliance power/minutes/days. Open the assumptions to change the tariff and factor. Save an experiment and show its entry under My experiments. A projected scenario never earns rewards.
4. **Wallet (60s):** Settle Ishita's closed period. The persisted balance increases. Click Test duplicate settlement; it awards zero additional points. Try changing a settled reading in Analytics: the meter period is locked. Select Away household and then Meter anomaly, settle each and show the hold reasons. Select Missing feed to show incomplete coverage. A coach answer of Away marks the referenced reading as away and holds the period.
5. **Community (45s):** Go to Community, show the comparable peer cohort and simulated aggregate. Switch to RWA view to see coverage and flags. Return to resident view. Opt-out removes a household from ranking; insufficient groups suppress ranking.
6. **Close (25s):** Explain that reliable daily meter integration, consent, calibrated prediction intervals, tariff/factor verification, trained ML, pilot evaluation and funded redemption are future work. Optional: manual bill evidence is a blank form on Home, saved pending review and never awards points.

## Reset / rehearsal

Click **Reset demo** in the footer and confirm. Reset only affects the new synthetic meter tables, ledger, experiments, responses and evidence; it does not delete legacy bill records. Select Ishita and check the balance returns to zero. Record a backup demo video on the laptop after rehearsal.

## Technical notes

- New demo is the default entrypoint; old bill-only screens and APIs remain in the repository as the legacy prototype, not part of the active demonstration.
- SQLite stores 9 synthetic households, 7 pre-generated electricity readings each (11–17 Dec 2026), frozen expected values, ledger, challenge and coach records. These are **not** real meter events. Editing a demo reading writes to SQLite.
- All households have the same assumed size/context (2BHK, 3 residents). Six seeded occupied households have complete eligible readings. Three cases demonstrate away, anomaly and missingness.
- Score: 50% improvement, 20% peer efficiency, 20% consistency, 10% reliability. The official score is withheld if any component is unavailable. A display-only partial-week preview may be shown with at least five eligible days and four qualifying opted-in peers; it does not authorize points. If the score is pending, use Review readings or Peer settings to resolve the indicated reason. Electricity only. Peer comparisons are synthetic and require at least 5 complete opted-in households.
- Settlement is a stricter demo policy: any away, missing or anomaly in the closed week holds the entire period. Signed savings account for both higher and lower use. A fixed 5% expected-use allowance is illustrative, **not** a calibrated lower confidence bound. Award 1 point/kg times the score multiplier, maintenance at 25%, total capped at 50; no certified credits or money. Unique household/period/policy key prevents duplicate payout. Ledger records score and conservative savings at settlement. Settled readings are locked.
- Offline calculator uses editable sample flat marginal rates/factors. The 30-day bill extrapolation uses the original illustrative electricity tariff; neither is a real tariff forecast. Local/manual bill evidence is pending for review, not OCR or verification.
- Test commands: `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.

