import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Sparkles, ArrowRight } from 'lucide-react';
import { api } from '../api.ts';
import type { CoachResponse } from '../../shared/types.ts';
import type { ScreenId } from '../../App.tsx';

interface CoachScreenProps {
  onNavigate: (screen: ScreenId) => void;
}

export const CoachScreen: React.FC<CoachScreenProps> = ({ onNavigate }) => {
  const [coachData, setCoachData] = useState<CoachResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCoach = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCoachAdvice();
      setCoachData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load energy coaching.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCoach();
  }, []);

  if (loading && !coachData) {
    return (
      <div className="bg-white border border-[#E4E7E3] rounded-2xl p-12 flex flex-col items-center justify-center text-center">
        <Loader2 className="w-7 h-7 text-[#0F766E] animate-spin" />
        <p className="mt-3 text-sm font-semibold text-[#141A16]">
          Preparing personalized tips from your verified metrics…
        </p>
      </div>
    );
  }

  if (error && !coachData) {
    return (
      <div className="bg-white border border-[#E4E7E3] rounded-2xl p-6 space-y-3">
        <p className="text-sm font-semibold text-[#BE123C]">{error}</p>
        <button
          type="button"
          onClick={loadCoach}
          className="px-4 min-h-[44px] rounded-xl bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!coachData) return null;
  const { tips, source, factsUsed } = coachData;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#141A16] tracking-tight">
            AI Energy Coach
          </h1>
          <p className="mt-1 text-sm text-[#525C55]">
            Actionable guidance phrased from your deterministic engine facts—saving ranges are strictly calculated from your tariff slab.
          </p>
        </div>

        <button
          type="button"
          onClick={loadCoach}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-[#D6DCD5] bg-white hover:bg-[#F6F7F5] text-xs font-semibold text-[#141A16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Advice
        </button>
      </div>

      {/* Computed Facts Context Grid */}
      <section className="bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-[#141A16]">
            Computed Facts Passed to Coach
          </h2>
          <span className="text-xs text-[#525C55]">
            {source === 'llm' ? 'Wording: Live LLM · Numbers: Engine' : 'Wording: Rule Engine · Numbers: Engine'}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#F6F7F5] rounded-xl p-3.5">
            <p className="text-xs text-[#525C55]">Usage vs Baseline</p>
            <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#141A16]">
              {factsUsed.unitsConsumed} / {factsUsed.baselineUnits} kWh
            </p>
            <p className="text-xs text-[#0F766E] font-medium">
              {factsUsed.reductionPct >= 0
                ? `${factsUsed.reductionPct.toFixed(1)}% reduction`
                : `${Math.abs(factsUsed.reductionPct).toFixed(1)}% above baseline`}
            </p>
          </div>

          <div className="bg-[#F6F7F5] rounded-xl p-3.5">
            <p className="text-xs text-[#525C55]">Tariff Slab Position</p>
            <p className="mt-1 text-sm font-bold text-[#141A16]">
              {factsUsed.currentSlabLabel}
            </p>
            <p className="text-xs text-[#525C55] mt-0.5 line-clamp-2">
              {factsUsed.distanceToNextSlabText}
            </p>
          </div>

          <div className="bg-[#F6F7F5] rounded-xl p-3.5">
            <p className="text-xs text-[#525C55]">Footprint & Spend</p>
            <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#141A16]">
              ₹{factsUsed.computedCostInr.toFixed(0)} · {factsUsed.co2eKg.toFixed(0)} kg
            </p>
            <p className="text-xs text-[#525C55]">
              Saved ₹{factsUsed.rupeesSaved.toFixed(0)} this cycle
            </p>
          </div>

          <div className="bg-[#F6F7F5] rounded-xl p-3.5">
            <p className="text-xs text-[#525C55]">Peer Comparison</p>
            <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#141A16]">
              Median {factsUsed.peerMedianReductionPct.toFixed(1)}%
            </p>
            <p className="text-xs text-[#525C55]">
              {factsUsed.userRank
                ? `Your rank: #${factsUsed.userRank} of ${factsUsed.totalPeers}`
                : 'Scan a bill to rank'}
            </p>
          </div>
        </div>
      </section>

      {/* 3 Personalized Tips */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tips.map((tip, index) => (
          <article
            key={index}
            className="bg-white border border-[#E4E7E3] rounded-2xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#525C55]">
                <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
                  Tip 0{index + 1}
                </span>
                <span>
                  {tip.effort} effort
                </span>
              </div>

              <p className="mt-3 text-sm sm:text-[15px] text-[#141A16] leading-relaxed">
                {tip.text}
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-[#EAECE8] flex items-center justify-between gap-2">
              <span className="text-xs text-[#525C55]">Engine est.</span>
              <span className="text-xs font-mono tabular-nums font-semibold text-[#15803D]">
                {tip.saving_range}
              </span>
            </div>
          </article>
        ))}
      </section>

      <div className="bg-[#EEF3F1] border border-[#D6E4DF] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-[#0F766E] shrink-0" />
          <p className="text-sm text-[#141A16]">
            Applying these steps next month keeps you well below Slab 3 and boosts your peer rank.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('leaderboard')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          See Peer Standings
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
