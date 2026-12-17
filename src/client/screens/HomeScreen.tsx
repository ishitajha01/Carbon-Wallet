import React from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import type { DashboardPayload } from '../api.ts';
import type { ScreenId } from '../../App.tsx';

interface HomeScreenProps {
  dashboard: DashboardPayload;
  onNavigate: (screen: ScreenId) => void;
  onResetDemo: () => void;
  resetting: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  dashboard,
  onNavigate,
  onResetDemo,
  resetting,
}) => {
  const { household, bills, leaderboardSummary, society } = dashboard;
  const latestAccepted = bills.find((b) => b.verdict === 'accepted') ?? null;
  const latestBill = bills[0] ?? null;

  const activeUnits = latestAccepted?.unitsConsumed ?? household.baselineUnits;
  const maxChartUnits = Math.max(
    household.baselineUnits,
    ...household.pastMonths.map((m) => m.unitsConsumed),
    latestAccepted?.unitsConsumed ?? 0,
    380,
  );

  const chartSeries = [
    ...household.pastMonths.map((m) => ({
      label: m.monthLabel.split(' ')[0],
      units: m.unitsConsumed,
      isCurrent: false,
    })),
    ...(latestAccepted
      ? [
          {
            label: 'Nov',
            units: latestAccepted.unitsConsumed,
            isCurrent: true,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Focal Hero Banner + Household Baseline */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-7 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525C55]">
              <span>
                {household.nickname} · {household.flatSize} · Meter{' '}
                <span className="font-mono tabular-nums text-[#141A16]">
                  {household.meterNumber}
                </span>
              </span>
              <button
                type="button"
                onClick={onResetDemo}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C55] hover:text-[#141A16] transition-colors min-h-[36px] px-2 rounded-lg hover:bg-[#F6F7F5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {resetting ? 'Resetting…' : 'Reset Demo'}
              </button>
            </div>

            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[#141A16] [text-wrap:balance]">
              {latestAccepted
                ? `You cut electricity use by ${latestAccepted.footprint.reductionPct.toFixed(1)}% vs baseline.`
                : 'Ready to verify your November electricity bill.'}
            </h1>

            <p className="mt-2 text-sm sm:text-base text-[#525C55] max-w-2xl leading-relaxed">
              {latestAccepted
                ? `Verified ${latestAccepted.unitsConsumed} kWh against your 6-month ${household.baselineUnits} kWh baseline—saving ${latestAccepted.footprint.co2eSavedKg.toFixed(1)} kg CO2e and ₹${latestAccepted.footprint.rupeesSaved.toFixed(0)} on your slab tariff.`
                : `Your 6-month rolling baseline is ${household.baselineUnits} kWh. Upload or snap your latest electricity bill to verify readings, calculate carbon and rupee savings, and earn Green Credits.`}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex items-center justify-center gap-2 bg-[#0F766E] hover:bg-[#0D635C] active:scale-[0.99] text-white font-semibold text-sm px-5 min-h-[48px] rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Scan Electricity Bill
            </button>

            {latestAccepted ? (
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="inline-flex items-center justify-center gap-2 bg-[#F6F7F5] hover:bg-[#EAECE8] text-[#141A16] font-medium text-sm px-4 min-h-[48px] rounded-xl border border-[#E4E7E3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#0F766E]" />
                View Coach Tips
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                className="inline-flex items-center justify-center gap-2 bg-[#F6F7F5] hover:bg-[#EAECE8] text-[#141A16] font-medium text-sm px-4 min-h-[48px] rounded-xl border border-[#E4E7E3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Peer Standings
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Credit Balance & Standing Card */}
        <div className="lg:col-span-4 bg-[#141A16] text-white rounded-2xl p-5 sm:p-7 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-white/70">Available Green Credits</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-4xl font-bold font-mono tabular-nums tracking-tight">
                {household.creditBalance}
              </span>
              <span className="text-sm text-white/75">credits</span>
            </div>
            <p className="mt-2 text-xs text-white/70 leading-relaxed">
              Earned only from accepted bills with verified usage reductions below your{' '}
              <span className="font-mono tabular-nums text-white">{household.baselineUnits} kWh</span>{' '}
              baseline.
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 flex items-center justify-between gap-3">
            <div className="text-xs">
              <span className="text-white/65 block">Peer Standing</span>
              <span className="font-semibold text-white">
                {leaderboardSummary.userIncluded && leaderboardSummary.userRank
                  ? `Rank #${leaderboardSummary.userRank} of ${leaderboardSummary.totalPeers}`
                  : 'Unranked · Confirm a bill'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('rewards')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white text-[#141A16] hover:bg-white/90 px-3.5 min-h-[44px] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Redeem
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Quantitative KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#525C55]">6-Month Baseline</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#141A16]">
            {household.baselineUnits} <span className="text-xs font-sans font-normal text-[#525C55]">kWh/mo</span>
          </p>
          <p className="mt-1 text-xs text-[#525C55]">May – Oct 2026 mean</p>
        </div>

        <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#525C55]">Latest Verified Usage</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#141A16]">
            {latestAccepted ? latestAccepted.unitsConsumed : '—'}{' '}
            <span className="text-xs font-sans font-normal text-[#525C55]">
              {latestAccepted ? 'kWh' : ''}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#0F766E] font-medium">
            {latestAccepted
              ? `${latestAccepted.footprint.unitsSaved > 0 ? '-' : '+'}${Math.abs(latestAccepted.footprint.unitsSaved)} kWh vs baseline`
              : 'Pending Nov scan'}
          </p>
        </div>

        <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#525C55]">Carbon Footprint</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#141A16]">
            {latestAccepted ? latestAccepted.footprint.co2eKg.toFixed(1) : (household.baselineUnits * 0.82).toFixed(1)}{' '}
            <span className="text-xs font-sans font-normal text-[#525C55]">kg CO2e</span>
          </p>
          <p className="mt-1 text-xs text-[#525C55]">
            {latestAccepted
              ? `Saved ${latestAccepted.footprint.co2eSavedKg.toFixed(1)} kg CO2e`
              : '0.82 kg CO2e / kWh grid factor'}
          </p>
        </div>

        <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-[#525C55]">Slab Tariff Cost</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#141A16]">
            ₹{latestAccepted ? latestAccepted.footprint.computedCostInr.toFixed(0) : '1,797'}
          </p>
          <p className="mt-1 text-xs text-[#525C55]">
            {latestAccepted
              ? `Saved ₹${latestAccepted.footprint.rupeesSaved.toFixed(0)} vs baseline`
              : 'Baseline slab estimate'}
          </p>
        </div>
      </section>

      {/* Main Content Split: Baseline History Chart + Slab Position / Recent Verification */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 6-Month Baseline Trend */}
        <div className="lg:col-span-7 bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#141A16]">Monthly Usage vs Baseline</h2>
              <p className="text-xs text-[#525C55]">
                Electricity consumption in kWh · Baseline line at {household.baselineUnits} kWh
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#525C55]">kWh / month</span>
          </div>

          <div className="mt-6 relative pt-4">
            {/* Baseline horizontal indicator */}
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[#0F766E]/60 pointer-events-none z-10"
              style={{
                bottom: `${Math.round((household.baselineUnits / maxChartUnits) * 144) + 24}px`,
              }}
            >
              <span className="absolute right-0 -top-5 text-[11px] font-mono tabular-nums text-[#0F766E] bg-white px-1">
                Avg {household.baselineUnits}
              </span>
            </div>

            <div className="flex items-end justify-between gap-1.5 sm:gap-3 h-48">
              {chartSeries.map((bar) => {
                const heightPx = Math.max(16, Math.round((bar.units / maxChartUnits) * 144));
                return (
                  <div
                    key={bar.label}
                    className="flex-1 min-w-0 flex flex-col items-center justify-end h-full"
                  >
                    <span className="text-[11px] font-mono tabular-nums text-[#525C55] mb-1.5 truncate max-w-full">
                      {bar.units}
                    </span>
                    <div
                      className={`w-full max-w-[40px] rounded-t-lg transition-all ${
                        bar.isCurrent ? 'bg-[#0F766E]' : 'bg-[#D6DCD5]'
                      }`}
                      style={{ height: `${heightPx}px` }}
                    />
                    <span
                      className={`mt-2 text-xs truncate max-w-full ${
                        bar.isCurrent ? 'font-semibold text-[#0F766E]' : 'text-[#525C55]'
                      }`}
                    >
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tariff Slab Position + Latest Verification + Society Pulse */}
        <div className="lg:col-span-5 space-y-4">
          {/* Tariff Slab & Distance to Next Slab */}
          <div className="bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141A16]">Tariff Slab Position</h2>
              <TrendingDown className="w-4 h-4 text-[#0F766E]" />
            </div>
            {latestAccepted ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-[#141A16]">
                  {latestAccepted.footprint.distanceToNextSlab.currentSlabLabel}
                </p>
                <p className="mt-1 text-xs text-[#525C55]">
                  {latestAccepted.footprint.distanceToNextSlab.message}
                </p>
                <div className="mt-3 h-2 w-full bg-[#EAECE8] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] rounded-full"
                    style={{
                      width: `${latestAccepted.footprint.distanceToNextSlab.progressInCurrentSlabPct}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-[#525C55] font-mono tabular-nums">
                  {activeUnits} kWh metered this cycle
                </p>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm font-medium text-[#141A16]">
                  Baseline sits in Slab 3 (201–400 kWh · ₹7.10/kWh)
                </p>
                <p className="mt-1 text-xs text-[#525C55]">
                  Dropping below 200 kWh moves your top units down to ₹5.20/kWh.
                </p>
              </div>
            )}
          </div>

          {/* Recent Bill Submissions */}
          <div className="bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141A16]">Recent Verification Log</h2>
              <span className="text-xs text-[#525C55] font-mono tabular-nums">
                {bills.length} {bills.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {latestBill ? (
              <div className="mt-3 divide-y divide-[#EAECE8]">
                {bills.slice(0, 3).map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141A16] truncate">
                        {b.billingPeriodStart} to {b.billingPeriodEnd}
                      </p>
                      <p className="text-xs text-[#525C55] font-mono tabular-nums">
                        {b.unitsConsumed} {b.unit} · {b.creditsAwarded > 0 ? `+${b.creditsAwarded} credits` : '0 credits'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        b.verdict === 'accepted'
                          ? 'text-[#15803D]'
                          : b.verdict === 'flagged'
                            ? 'text-[#B45309]'
                            : 'text-[#BE123C]'
                      }`}
                    >
                      {b.verdict === 'accepted' && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {b.verdict === 'flagged' && <AlertTriangle className="w-3.5 h-3.5" />}
                      {b.verdict === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
                      {b.verdict.charAt(0).toUpperCase() + b.verdict.slice(1)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#525C55]">
                No bills confirmed yet this month. Scan your electricity bill to log your first verification.
              </p>
            )}
          </div>

          {/* Society Pulse Summary */}
          <div className="bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141A16]">{society.societyName}</h2>
              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Society View
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[#525C55]">
              {society.participatingHouseholds} of {society.totalHouseholds} flats participating ·{' '}
              <span className="font-mono tabular-nums text-[#141A16] font-medium">
                {society.totalCo2eSavedKg} kg CO2e
              </span>{' '}
              saved collectively this cycle.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
