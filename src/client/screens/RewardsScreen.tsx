import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Gift, Loader2, Ticket } from 'lucide-react';
import { api, type RewardsApiResponse } from '../api.ts';
import type { VoucherRedemption } from '../../shared/types.ts';

interface RewardsScreenProps {
  onBalanceChanged: (newBalance: number) => void;
}

export const RewardsScreen: React.FC<RewardsScreenProps> = ({ onBalanceChanged }) => {
  const [data, setData] = useState<RewardsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justRedeemed, setJustRedeemed] = useState<VoucherRedemption | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadRewards = async () => {
    setLoading(true);
    try {
      const res = await api.getRewards();
      setData(res);
      onBalanceChanged(res.creditBalance);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load rewards.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRewards();
  }, []);

  const handleRedeem = async (offerId: string) => {
    setRedeemingId(offerId);
    setErrorMsg(null);
    try {
      const res = await api.redeemOffer(offerId);
      setJustRedeemed(res.redemption);
      onBalanceChanged(res.newCreditBalance);
      setData((prev) =>
        prev
          ? {
              ...prev,
              creditBalance: res.newCreditBalance,
              redemptions: [res.redemption, ...prev.redemptions],
            }
          : prev,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Redemption failed.');
    } finally {
      setRedeemingId(null);
    }
  };

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#E4E7E3] rounded-2xl p-12 flex flex-col items-center justify-center">
        <Loader2 className="w-7 h-7 text-[#0F766E] animate-spin" />
        <p className="mt-3 text-sm text-[#525C55]">Loading local eco-partner offers…</p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Header + Balance */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#141A16] tracking-tight">
            Partner Rewards
          </h1>
          <p className="mt-1 text-sm text-[#525C55]">
            Redeem verified Green Credits for neighborhood transit, clean energy, and co-op offers.
          </p>
        </div>

        <div className="bg-[#141A16] text-white rounded-2xl px-5 py-3 flex items-center gap-3 shrink-0">
          <Award className="w-5 h-5 text-[#2DD4BF]" />
          <div>
            <p className="text-[11px] text-white/70">Available Balance</p>
            <p className="text-lg font-bold font-mono tabular-nums">
              {data.creditBalance} Credits
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-2xl p-4 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Instant Voucher Confirmation Banner */}
      {justRedeemed && (
        <section className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Ticket className="w-6 h-6 text-[#15803D] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-[#15803D]">
                Voucher Issued · -{justRedeemed.creditCost} Credits
              </p>
              <h2 className="text-lg font-bold text-[#141A16] mt-0.5">
                {justRedeemed.offerTitle}
              </h2>
              <p className="text-xs text-[#525C55]">
                {justRedeemed.partnerName} · Present this code at checkout
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white border border-[#BBF7D0] rounded-xl px-4 py-2.5">
            <span className="font-mono tabular-nums text-base font-bold text-[#141A16]">
              {justRedeemed.voucherCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopyCode(justRedeemed.voucherCode)}
              className="p-2 text-[#0F766E] hover:bg-[#F6F7F5] rounded-lg cursor-pointer"
              aria-label="Copy voucher code"
            >
              {copiedCode === justRedeemed.voucherCode ? (
                <Check className="w-4 h-4 text-[#15803D]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </section>
      )}

      {/* Partner Offers Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.offers.map((offer) => {
          const canAfford = data.creditBalance >= offer.creditCost;
          const isRedeeming = redeemingId === offer.id;

          return (
            <article
              key={offer.id}
              className="bg-white border border-[#E4E7E3] rounded-2xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#525C55]">
                  <span>{offer.partnerName} · {offer.category}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
                    {offer.valueLabel}
                  </span>
                </div>

                <h2 className="mt-2.5 text-lg font-bold text-[#141A16]">{offer.title}</h2>
                <p className="mt-1.5 text-sm text-[#525C55] leading-relaxed">
                  {offer.description}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-[#EAECE8] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#525C55]">{offer.terms}</span>
                  <span className="font-mono tabular-nums font-bold text-[#141A16] whitespace-nowrap shrink-0">
                    {offer.creditCost} cr
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canAfford || isRedeeming}
                  onClick={() => handleRedeem(offer.id)}
                  className={`w-full min-h-[44px] rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
                    canAfford
                      ? 'bg-[#0F766E] hover:bg-[#0D635C] text-white cursor-pointer'
                      : 'bg-[#F6F7F5] text-[#525C55] border border-[#E4E7E3] cursor-not-allowed'
                  }`}
                >
                  {isRedeeming ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Issuing Voucher…
                    </>
                  ) : canAfford ? (
                    <>
                      <Gift className="w-4 h-4" />
                      Redeem for {offer.creditCost} Credits
                    </>
                  ) : (
                    `Need ${offer.creditCost - data.creditBalance} more credits`
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Redeemed Voucher History */}
      <section className="bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#141A16]">My Redeemed Vouchers</h2>
        {data.redemptions.length === 0 ? (
          <p className="mt-2 text-xs text-[#525C55]">
            No vouchers redeemed yet. Choose a partner offer above to generate an instant voucher code.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#EAECE8]">
            {data.redemptions.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#141A16]">{r.offerTitle}</p>
                  <p className="text-xs text-[#525C55]">
                    {r.partnerName} · {r.creditCost} credits ·{' '}
                    {new Date(r.redeemedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-sm font-bold text-[#0F766E] bg-[#F6F7F5] border border-[#E4E7E3] px-3 py-1.5 rounded-lg">
                    {r.voucherCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(r.voucherCode)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#F6F7F5] text-[#525C55] cursor-pointer"
                    aria-label="Copy voucher code"
                  >
                    {copiedCode === r.voucherCode ? (
                      <Check className="w-4 h-4 text-[#15803D]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
