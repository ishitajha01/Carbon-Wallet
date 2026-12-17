import React, { useEffect, useState } from 'react';
import { Building2, Camera, Loader2, ShieldCheck, Trophy } from 'lucide-react';
import { api, type LeaderboardApiResponse } from '../api.ts';
import type { ScreenId } from '../../App.tsx';

interface LeaderboardScreenProps {
  onNavigate: (screen: ScreenId) => void;
}

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({ onNavigate }) => {
  const [data, setData] = useState<LeaderboardApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'peers' | 'society'>('peers');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getLeaderboard()
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#E4E7E3] rounded-2xl p-12 flex flex-col items-center justify-center">
        <Loader2 className="w-7 h-7 text-[#0F766E] animate-spin" />
        <p className="mt-3 text-sm text-[#525C55]">Loading fair peer standings…</p>
      </div>
    );
  }

  if (!data) return null;
  const { entries, userIncluded, userRank, peerMedianReductionPct, society } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#141A16] tracking-tight">
            Fair Peer Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[#525C55]">
            Ranked strictly by % reduction against each household&apos;s own rolling baseline—never raw kWh consumption.
          </p>
        </div>

        {/* Interactive segmented tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#EAECE8] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setTab('peers')}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'peers'
                ? 'bg-white text-[#141A16] shadow-xs'
                : 'text-[#525C55] hover:text-[#141A16]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Peer Rankings
          </button>
          <button
            type="button"
            onClick={() => setTab('society')}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'society'
                ? 'bg-white text-[#141A16] shadow-xs'
                : 'text-[#525C55] hover:text-[#141A16]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Society Pulse
          </button>
        </div>
      </div>

      {tab === 'peers' ? (
        <>
          {/* User Standing Notice */}
          {!userIncluded ? (
            <div className="bg-white border border-[#E4E7E3] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#141A16]">
                  Your household isn&apos;t ranked for November yet
                </p>
                <p className="mt-0.5 text-xs text-[#525C55]">
                  Peer median is currently {peerMedianReductionPct.toFixed(1)}% reduction. Confirm an accepted electricity bill to join the leaderboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                className="inline-flex items-center gap-2 bg-[#0F766E] hover:bg-[#0D635C] text-white font-semibold text-xs px-4 min-h-[44px] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Scan Bill to Join
              </button>
            </div>
          ) : (
            <div className="bg-[#EEF3F1] border border-[#C6DDD6] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6 text-[#0F766E] shrink-0" />
                <div>
                  <p className="text-sm font-bold text-[#141A16]">
                    Maple 5A (You) · Ranked #{userRank} of {entries.length} households
                  </p>
                  <p className="text-xs text-[#525C55]">
                    Peer median reduction: {peerMedianReductionPct.toFixed(1)}% · Only % change is shared publicly.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Fair Rankings List */}
          <div className="bg-white border border-[#E4E7E3] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EAECE8] flex items-center justify-between text-xs font-medium text-[#525C55]">
              <span>Rank · Household</span>
              <span>% Reduction vs Baseline</span>
            </div>

            <div className="divide-y divide-[#EAECE8]">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className={`px-5 py-3.5 flex items-center justify-between gap-4 ${
                    entry.isCurrentUser ? 'bg-[#F0FDF4]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-7 text-sm font-mono tabular-nums font-bold shrink-0 ${
                        entry.rank <= 3 ? 'text-[#0F766E]' : 'text-[#525C55]'
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          entry.isCurrentUser
                            ? 'font-bold text-[#141A16]'
                            : 'font-medium text-[#141A16]'
                        }`}
                      >
                        {entry.nickname}
                      </p>
                      <p className="text-xs text-[#525C55]">
                        {entry.flatSize} · Normalized vs own 6-mo baseline
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-sm font-mono tabular-nums font-bold whitespace-nowrap shrink-0 ${
                      entry.reductionPct > 0
                        ? 'text-[#15803D]'
                        : entry.reductionPct < 0
                          ? 'text-[#BE123C]'
                          : 'text-[#525C55]'
                    }`}
                  >
                    {entry.reductionPct > 0 ? `-${entry.reductionPct.toFixed(1)}%` : `${Math.abs(entry.reductionPct).toFixed(1)}% up`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        /* Stretch Goal: Simple Society Dashboard with Seeded Aggregates */
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#525C55]">Society CO2e Saved</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F766E]">
                {society.totalCo2eSavedKg.toFixed(1)} kg
              </p>
              <p className="mt-1 text-xs text-[#525C55]">Collective cycle impact</p>
            </div>
            <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#525C55]">Participating Flats</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#141A16]">
                {society.participatingHouseholds} / {society.totalHouseholds}
              </p>
              <p className="mt-1 text-xs text-[#525C55]">
                {Math.round((society.participatingHouseholds / society.totalHouseholds) * 100)}% active adoption
              </p>
            </div>
            <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#525C55]">Verified Bills</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#141A16]">
                {society.verifiedBillsThisMonth}
              </p>
              <p className="mt-1 text-xs text-[#525C55]">Passed V1–V8 this cycle</p>
            </div>
            <div className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#525C55]">Avg Reduction</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#15803D]">
                -{society.averageReductionPct.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-[#525C55]">vs rolling baseline</p>
            </div>
          </div>

          <div className="bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
            <h2 className="text-base font-bold text-[#141A16]">
              {society.societyName} · Wing Breakdown
            </h2>
            <div className="mt-4 divide-y divide-[#EAECE8]">
              {society.blocks.map((b) => (
                <div key={b.blockName} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#141A16]">{b.blockName}</p>
                    <p className="text-xs text-[#525C55]">
                      {b.participatingCount} verified households
                    </p>
                  </div>
                  <span className="text-sm font-mono tabular-nums font-bold text-[#0F766E]">
                    -{b.avgReductionPct.toFixed(1)}% avg
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
