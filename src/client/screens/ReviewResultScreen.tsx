import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Info,
  Loader2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { api, type ConfirmBillApiResponse } from '../api.ts';
import type { DocumentType, ExtractedBillFields, UtilityType } from '../../shared/types.ts';
import type { ScreenId } from '../../App.tsx';

interface ReviewResultScreenProps {
  initialFields: ExtractedBillFields;
  imageDataUrl: string | null;
  manualFallbackReason?: string;
  provider?: string;
  confirmedResult: ConfirmBillApiResponse | null;
  onConfirmed: (result: ConfirmBillApiResponse) => void;
  onDiscard: () => void;
  onNavigate: (screen: ScreenId) => void;
}

function ConfidenceIndicator({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const label = score >= 0.85 ? 'High' : score >= 0.65 ? 'Medium' : 'Check';
  const color =
    score >= 0.85
      ? 'text-[#15803D]'
      : score >= 0.65
        ? 'text-[#B45309]'
        : 'text-[#BE123C]';

  return (
    <span className={`text-xs font-mono tabular-nums font-medium ${color}`}>
      {label} {pct}%
    </span>
  );
}

export const ReviewResultScreen: React.FC<ReviewResultScreenProps> = ({
  initialFields,
  imageDataUrl,
  manualFallbackReason,
  provider,
  confirmedResult,
  onConfirmed,
  onDiscard,
  onNavigate,
}) => {
  const [form, setForm] = useState<ExtractedBillFields>(initialFields);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await api.confirmBill({
        utility: form.utility,
        document_type: form.document_type,
        billing_period_start: form.billing_period_start,
        billing_period_end: form.billing_period_end,
        previous_reading: Number(form.previous_reading),
        current_reading: Number(form.current_reading),
        units_consumed: Number(form.units_consumed),
        unit: form.unit,
        amount_due: Number(form.amount_due),
        meter_number: form.meter_number.trim() || 'UNKNOWN',
      });
      onConfirmed(res);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to confirm bill.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedResult) {
    const { bill, verification, creditResult, newCreditBalance } = confirmedResult;
    const { footprint } = bill;

    return (
      <div className="space-y-6">
        {/* Verdict Banner */}
        <section
          className={`rounded-2xl p-5 sm:p-7 border ${
            verification.verdict === 'accepted'
              ? 'bg-[#F0FDF4] border-[#BBF7D0]'
              : verification.verdict === 'flagged'
                ? 'bg-[#FFFBEB] border-[#FDE68A]'
                : 'bg-[#FFF1F2] border-[#FECDD3]'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {verification.verdict === 'accepted' && (
                <CheckCircle2 className="w-7 h-7 text-[#15803D] shrink-0 mt-0.5" />
              )}
              {verification.verdict === 'flagged' && (
                <AlertTriangle className="w-7 h-7 text-[#B45309] shrink-0 mt-0.5" />
              )}
              {verification.verdict === 'rejected' && (
                <XCircle className="w-7 h-7 text-[#BE123C] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-xs font-medium text-[#525C55]">
                  Verification Result · {bill.billingPeriodStart} to {bill.billingPeriodEnd}
                </p>
                <h1 className="mt-1 text-2xl font-bold text-[#141A16]">
                  {verification.verdict === 'accepted' && 'Bill Accepted & Verified'}
                  {verification.verdict === 'flagged' && 'Bill Flagged & Held (No Credit)'}
                  {verification.verdict === 'rejected' && 'Bill Rejected by Verification Engine'}
                </h1>
                <p className="mt-1.5 text-sm text-[#141A16]">
                  {verification.reasons.join(' ')}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E4E7E3] rounded-xl px-4 py-3 text-right shrink-0">
              <p className="text-xs text-[#525C55]">Credits Awarded</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0F766E]">
                +{creditResult.creditsAwarded}
              </p>
              <p className="text-[11px] text-[#525C55]">Balance: {newCreditBalance} credits</p>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#525C55]">{creditResult.reason}</p>
        </section>

        {/* Detailed Checks + Footprint Engine Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Verification Rules V1, V2, V3, V6, V8 */}
          <div className="lg:col-span-6 bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#141A16]">Verification Rule Checks</h2>
            <p className="text-xs text-[#525C55] mt-0.5">
              Deterministic checks run before any footprint or credit update.
            </p>

            <div className="mt-4 divide-y divide-[#EAECE8]">
              {verification.checks.map((chk) => (
                <div key={chk.rule} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#141A16]">
                      <span className="font-mono">{chk.rule}</span> · {chk.label}
                    </p>
                    <p className="mt-0.5 text-xs text-[#525C55] leading-relaxed">{chk.reason}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      chk.status === 'pass'
                        ? 'text-[#15803D]'
                        : chk.status === 'flag'
                          ? 'text-[#B45309]'
                          : 'text-[#BE123C]'
                    }`}
                  >
                    {chk.status === 'pass' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {chk.status === 'flag' && <AlertTriangle className="w-3.5 h-3.5" />}
                    {chk.status === 'reject' && <XCircle className="w-3.5 h-3.5" />}
                    {chk.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Footprint, Slab Tariff & Savings */}
          <div className="lg:col-span-6 bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#141A16]">Footprint & Slab Tariff Engine</h2>
              <p className="text-xs text-[#525C55] mt-0.5">
                Computed deterministically against your {footprint.baselineUnits} kWh baseline.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#F6F7F5] rounded-xl p-3">
                <p className="text-xs text-[#525C55]">Usage</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#141A16]">
                  {footprint.unitsConsumed} <span className="text-xs font-sans font-normal">kWh</span>
                </p>
                <p className="text-[11px] text-[#0F766E] font-medium">
                  {footprint.reductionPct >= 0 ? `-${footprint.reductionPct}%` : `+${Math.abs(footprint.reductionPct)}%`} vs avg
                </p>
              </div>
              <div className="bg-[#F6F7F5] rounded-xl p-3">
                <p className="text-xs text-[#525C55]">Carbon</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#141A16]">
                  {footprint.co2eKg.toFixed(1)} <span className="text-xs font-sans font-normal">kg</span>
                </p>
                <p className="text-[11px] text-[#525C55]">
                  Saved {footprint.co2eSavedKg.toFixed(1)} kg
                </p>
              </div>
              <div className="bg-[#F6F7F5] rounded-xl p-3">
                <p className="text-xs text-[#525C55]">Slab Cost</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#141A16]">
                  ₹{footprint.computedCostInr.toFixed(0)}
                </p>
                <p className="text-[11px] text-[#525C55]">
                  Saved ₹{footprint.rupeesSaved.toFixed(0)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#141A16] mb-2">Slab Tariff Breakdown</p>
              <div className="space-y-1.5 text-xs">
                {footprint.slabBreakdown.map((s) => (
                  <div key={s.label} className="flex items-center justify-between text-[#525C55]">
                    <span>
                      {s.label} ({s.unitsInSlab} kWh × ₹{s.rateInr.toFixed(2)})
                    </span>
                    <span className="font-mono tabular-nums text-[#141A16]">
                      ₹{s.amountInr.toFixed(2)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between text-[#525C55]">
                  <span>Fixed Meter Charge</span>
                  <span className="font-mono tabular-nums text-[#141A16]">
                    ₹{footprint.fixedChargeInr.toFixed(2)}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-[#EAECE8] flex items-center justify-between font-semibold text-[#141A16]">
                  <span>Distance to Next Slab</span>
                  <span className="text-right text-[#0F766E]">
                    {footprint.distanceToNextSlab.unitsToNextSlab !== null
                      ? `${footprint.distanceToNextSlab.unitsToNextSlab} kWh margin`
                      : 'Top slab'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Next Actions */}
        <section className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('coach')}
            className="inline-flex items-center gap-2 bg-[#0F766E] hover:bg-[#0D635C] text-white font-semibold text-sm px-5 min-h-[48px] rounded-xl transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Get AI Coach Tips
          </button>
          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className="inline-flex items-center gap-2 bg-white border border-[#E4E7E3] hover:bg-[#F6F7F5] text-[#141A16] font-semibold text-sm px-4 min-h-[48px] rounded-xl transition-colors cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#0F766E]" />
            View Leaderboard
          </button>
          <button
            type="button"
            onClick={() => onNavigate('rewards')}
            className="inline-flex items-center gap-2 bg-white border border-[#E4E7E3] hover:bg-[#F6F7F5] text-[#141A16] font-semibold text-sm px-4 min-h-[48px] rounded-xl transition-colors cursor-pointer"
          >
            <Award className="w-4 h-4 text-[#0F766E]" />
            Redeem Credits
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#141A16] tracking-tight">
          Review & Confirm Readings
        </h1>
        <p className="mt-1 text-sm text-[#525C55]">
          {provider
            ? `Extracted via ${
                provider === 'anthropic'
                  ? 'Claude Vision'
                  : provider === 'gemini'
                    ? 'Gemini Vision'
                    : 'Demo OCR Extractor'
              } · Verify each field before saving. Nothing is saved without confirmation.`
            : 'Edit or complete your bill fields below. Nothing is saved until you click Confirm.'}
        </p>
      </div>

      {manualFallbackReason && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-2xl p-4 flex items-start gap-3 text-sm">
          <Info className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Manual Entry Fallback Active</p>
            <p className="text-xs mt-0.5">{manualFallbackReason}</p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-2xl p-4 text-sm">
          {submitError}
        </div>
      )}

      <form onSubmit={handleConfirm} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Bill Image Preview */}
        {imageDataUrl && (
          <div className="lg:col-span-4 bg-white border border-[#E4E7E3] rounded-2xl p-4">
            <p className="text-xs font-medium text-[#525C55] mb-2">Scanned Document Preview</p>
            <img
              src={imageDataUrl}
              alt="Scanned electricity bill preview"
              referrerPolicy="no-referrer"
              className="w-full rounded-xl border border-[#EAECE8] object-contain max-h-[420px] bg-[#F6F7F5]"
            />
          </div>
        )}

        {/* Editable Fields */}
        <div
          className={`${
            imageDataUrl ? 'lg:col-span-8' : 'lg:col-span-12'
          } bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6 space-y-5`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Utility */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Utility</label>
                <ConfidenceIndicator score={form.confidence.utility} />
              </div>
              <select
                value={form.utility}
                onChange={(e) =>
                  setForm((f) => ({ ...f, utility: e.target.value as UtilityType }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] bg-white text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              >
                <option value="electricity">Electricity</option>
                <option value="water" disabled>Water (Coming soon)</option>
                <option value="gas" disabled>Gas (Coming soon)</option>
              </select>
            </div>

            {/* Document Type */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Document Type</label>
                <ConfidenceIndicator score={form.confidence.document_type} />
              </div>
              <select
                value={form.document_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, document_type: e.target.value as DocumentType }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] bg-white text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              >
                <option value="electricity_bill">Electricity Bill</option>
                <option value="water_bill">Water Bill</option>
                <option value="gas_bill">Gas Bill</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>

            {/* Meter Number */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Meter Number</label>
                <ConfidenceIndicator score={form.confidence.meter_number} />
              </div>
              <input
                type="text"
                required
                value={form.meter_number}
                onChange={(e) => setForm((f) => ({ ...f, meter_number: e.target.value }))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Unit */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Unit</label>
                <ConfidenceIndicator score={form.confidence.unit} />
              </div>
              <input
                type="text"
                required
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Billing Period Start */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Billing Period Start</label>
                <ConfidenceIndicator score={form.confidence.billing_period_start} />
              </div>
              <input
                type="date"
                required
                value={form.billing_period_start}
                onChange={(e) =>
                  setForm((f) => ({ ...f, billing_period_start: e.target.value }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Billing Period End */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Billing Period End</label>
                <ConfidenceIndicator score={form.confidence.billing_period_end} />
              </div>
              <input
                type="date"
                required
                value={form.billing_period_end}
                onChange={(e) =>
                  setForm((f) => ({ ...f, billing_period_end: e.target.value }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Previous Reading */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Previous Reading</label>
                <ConfidenceIndicator score={form.confidence.previous_reading} />
              </div>
              <input
                type="number"
                step="0.01"
                required
                value={form.previous_reading}
                onChange={(e) =>
                  setForm((f) => ({ ...f, previous_reading: Number(e.target.value) }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono tabular-nums text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Current Reading */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Current Reading</label>
                <ConfidenceIndicator score={form.confidence.current_reading} />
              </div>
              <input
                type="number"
                step="0.01"
                required
                value={form.current_reading}
                onChange={(e) =>
                  setForm((f) => ({ ...f, current_reading: Number(e.target.value) }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono tabular-nums text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Units Consumed */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Units Consumed</label>
                <ConfidenceIndicator score={form.confidence.units_consumed} />
              </div>
              <input
                type="number"
                step="0.01"
                required
                value={form.units_consumed}
                onChange={(e) =>
                  setForm((f) => ({ ...f, units_consumed: Number(e.target.value) }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono tabular-nums text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {/* Amount Due */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#525C55]">Amount Due (₹)</label>
                <ConfidenceIndicator score={form.confidence.amount_due} />
              </div>
              <input
                type="number"
                step="0.01"
                required
                value={form.amount_due}
                onChange={(e) =>
                  setForm((f) => ({ ...f, amount_due: Number(e.target.value) }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6DCD5] font-mono tabular-nums text-sm text-[#141A16] focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#EAECE8] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onDiscard}
              className="px-4 min-h-[48px] rounded-xl border border-[#D6DCD5] text-sm font-medium text-[#525C55] hover:text-[#141A16] hover:bg-[#F6F7F5] transition-colors cursor-pointer"
            >
              Discard Scan
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 bg-[#0F766E] hover:bg-[#0D635C] text-white font-semibold text-sm px-6 min-h-[48px] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying & Computing…
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm & Verify Bill
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
