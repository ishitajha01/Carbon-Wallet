import { useCallback, useEffect, useState } from 'react';
import { Award, BarChart3, Home, Loader2, Sparkles, Users } from 'lucide-react';
import { api, type ConfirmBillApiResponse, type DashboardPayload } from './client/api.ts';
import { CoachScreen } from './client/screens/CoachScreen.tsx';
import { HomeScreen } from './client/screens/HomeScreen.tsx';
import { LeaderboardScreen } from './client/screens/LeaderboardScreen.tsx';
import { ReviewResultScreen } from './client/screens/ReviewResultScreen.tsx';
import { RewardsScreen } from './client/screens/RewardsScreen.tsx';
import { ScanBillScreen } from './client/screens/ScanBillScreen.tsx';
import type { ExtractedBillFields } from './shared/types.ts';

export type ScreenId = 'home' | 'analytics' | 'scan' | 'review' | 'coach' | 'leaderboard' | 'rewards';

interface PendingReviewState {
  fields: ExtractedBillFields;
  imageDataUrl: string | null;
  manualFallbackReason?: string;
  provider?: string;
  confirmedResult: ConfirmBillApiResponse | null;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [pendingReview, setPendingReview] = useState<PendingReviewState | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const data = await api.getDashboard();
      setDashboard(data);
    } catch {
      setDashboard(null);
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      setPendingReview(null);
      await loadDashboard();
      setScreen('home');
    } finally {
      setResetting(false);
    }
  };

  const handleBalanceChanged = (newBalance: number) => {
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            household: { ...prev.household, creditBalance: newBalance },
          }
        : prev,
    );
  };

  const navItems: Array<{ id: ScreenId; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'coach', label: 'Coach', icon: Sparkles },
    { id: 'leaderboard', label: 'Community', icon: Users },
    { id: 'rewards', label: 'Wallet', icon: Award },
  ];

  const activeNavId: ScreenId = screen === 'review' || screen === 'scan' ? 'home' : screen;

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7F2] text-[#173F35]">
      {/* Desktop & Mobile Top Navigation Header */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 backdrop-blur-md border-b border-[#E4E7E3]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="text-xl font-bold font-display tracking-tight text-[#141A16] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Carbon Wallet
          </button>

          {/* Zone 2: Desktop Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeNavId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#0F766E] font-semibold border-b-2 border-[#0F766E]'
                      : 'text-[#525C55] hover:text-[#141A16]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setScreen('rewards')}
              className="md:hidden inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-[#0F766E] min-h-[44px] px-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Wallet
            </button>
            <button
              type="button"
              onClick={() => setScreen('scan')}
              className="hidden md:inline-flex items-center justify-center bg-[#0F766E] hover:bg-[#0D635C] text-white text-xs font-semibold px-4 min-h-[40px] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Scan Bill
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:py-8">
        {loadingDashboard && !dashboard ? (
          <div className="bg-white border border-[#E4E7E3] rounded-2xl p-12 flex flex-col items-center justify-center">
            <Loader2 className="w-7 h-7 text-[#0F766E] animate-spin" />
            <p className="mt-3 text-sm text-[#525C55]">Loading household ledger…</p>
          </div>
        ) : (
          <>
            {(screen === 'home' || screen === 'analytics') && (
              <HomeScreen
                analyticsOnly={screen === 'analytics'}
                dashboard={dashboard}
                onNavigate={setScreen}
                onResetDemo={handleResetDemo}
                resetting={resetting}
              />
            )}

            {screen === 'scan' && (
              <ScanBillScreen
                onExtracted={({ fields, imageDataUrl, manualFallbackReason, provider }) => {
                  setPendingReview({
                    fields,
                    imageDataUrl,
                    manualFallbackReason,
                    provider,
                    confirmedResult: null,
                  });
                  setScreen('review');
                }}
              />
            )}

            {screen === 'review' && pendingReview && (
              <ReviewResultScreen
                initialFields={pendingReview.fields}
                imageDataUrl={pendingReview.imageDataUrl}
                manualFallbackReason={pendingReview.manualFallbackReason}
                provider={pendingReview.provider}
                confirmedResult={pendingReview.confirmedResult}
                onConfirmed={(result) => {
                  setPendingReview((prev) =>
                    prev ? { ...prev, confirmedResult: result } : prev,
                  );
                  void loadDashboard();
                }}
                onDiscard={() => {
                  setPendingReview(null);
                  setScreen('scan');
                }}
                onNavigate={setScreen}
              />
            )}

            {screen === 'coach' && <CoachScreen onNavigate={setScreen} />}

            {screen === 'leaderboard' && <LeaderboardScreen onNavigate={setScreen} />}

            {screen === 'rewards' && (
              <RewardsScreen onBalanceChanged={handleBalanceChanged} />
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (5 thumb destinations, <= 15% mobile height combined with top bar) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E4E7E3] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNavId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
                  isActive ? 'text-[#0F766E]' : 'text-[#525C55]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.8} />
                <span className="text-[11px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
