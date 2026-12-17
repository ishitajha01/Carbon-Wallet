import React, { useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Zap,
  Droplets,
  Flame,
  FileEdit,
  Loader2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { api } from '../api.ts';
import {
  SAMPLE_BILL_PRESETS,
  renderSampleBillImage,
  type SampleBillPreset,
} from '../sampleBillCanvas.ts';
import type { ExtractedBillFields, UtilityType } from '../../shared/types.ts';

interface ScanBillScreenProps {
  onExtracted: (params: {
    fields: ExtractedBillFields;
    imageDataUrl: string | null;
    manualFallbackReason?: string;
    provider?: string;
  }) => void;
}

const EMPTY_MANUAL_FIELDS: ExtractedBillFields = {
  document_type: 'electricity_bill',
  utility: 'electricity',
  billing_period_start: '2026-11-01',
  billing_period_end: '2026-11-30',
  previous_reading: 4120,
  current_reading: 4368,
  units_consumed: 248,
  unit: 'kWh',
  amount_due: 1286,
  meter_number: 'KA-BES-492018',
  confidence: {
    document_type: 1,
    utility: 1,
    billing_period_start: 1,
    billing_period_end: 1,
    previous_reading: 1,
    current_reading: 1,
    units_consumed: 1,
    unit: 1,
    amount_due: 1,
    meter_number: 1,
  },
};

export const ScanBillScreen: React.FC<ScanBillScreenProps> = ({ onExtracted }) => {
  const [selectedUtility] = useState<UtilityType>('electricity');
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const processImageDataUrl = async (
    dataUrl: string,
    samplePresetFallback?: SampleBillPreset,
  ) => {
    setIsExtracting(true);
    setErrorMsg(null);
    try {
      const response = await api.extractBill(dataUrl, samplePresetFallback?.id);
      if (response.ok) {
        onExtracted({
          fields: response.data,
          imageDataUrl: dataUrl,
          provider: response.provider,
        });
      } else {
        const seedFields: ExtractedBillFields = samplePresetFallback
          ? {
              document_type: 'electricity_bill',
              utility: 'electricity',
              billing_period_start: samplePresetFallback.periodStart,
              billing_period_end: samplePresetFallback.periodEnd,
              previous_reading: samplePresetFallback.previousReading,
              current_reading: samplePresetFallback.currentReading,
              units_consumed: samplePresetFallback.unitsConsumed,
              unit: 'kWh',
              amount_due: samplePresetFallback.amountDue,
              meter_number: samplePresetFallback.meterNumber,
              confidence: {
                document_type: 0.96,
                utility: 0.98,
                billing_period_start: 0.91,
                billing_period_end: 0.92,
                previous_reading: 0.94,
                current_reading: 0.95,
                units_consumed: 0.96,
                unit: 0.99,
                amount_due: 0.82,
                meter_number: 0.94,
              },
            }
          : {
              ...EMPTY_MANUAL_FIELDS,
              confidence: {
                document_type: 0.85,
                utility: 0.9,
                billing_period_start: 0.72,
                billing_period_end: 0.72,
                previous_reading: 0.55,
                current_reading: 0.55,
                units_consumed: 0.55,
                unit: 0.95,
                amount_due: 0.55,
                meter_number: 0.75,
              },
            };

        onExtracted({
          fields: seedFields,
          imageDataUrl: dataUrl,
          manualFallbackReason: response.error,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to scan bill image. Try manual entry below.',
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const resizeImageDataUrl = (rawDataUrl: string): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && rawDataUrl.length < 1_500_000) {
          resolve(rawDataUrl);
          return;
        }
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const optimized = await resizeImageDataUrl(reader.result);
        void processImageDataUrl(optimized);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openLiveCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      cameraInputRef.current?.click();
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1080;
    canvas.height = video.videoHeight || 1440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    void processImageDataUrl(dataUrl);
  };

  const handleRunSample = async (preset: SampleBillPreset) => {
    if (preset.imageUrl) {
      setIsExtracting(true);
      setErrorMsg(null);
      try {
        const res = await fetch(preset.imageUrl);
        if (!res.ok) throw new Error('Could not load sample bill photo.');
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Failed to read image data.'));
          reader.onerror = () => reject(new Error('Failed to read image data.'));
          reader.readAsDataURL(blob);
        });
        await processImageDataUrl(dataUrl, preset);
      } catch (err) {
        setIsExtracting(false);
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load sample bill image.',
        );
      }
      return;
    }

    const dataUrl = renderSampleBillImage(preset);
    if (!dataUrl) return;
    void processImageDataUrl(dataUrl, preset);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#141A16] tracking-tight">
          Scan Utility Bill
        </h1>
        <p className="mt-1 text-sm text-[#525C55]">
          Upload or capture your electricity bill. Nothing is saved until you review and confirm the extracted readings.
        </p>
      </div>

      {/* Utility Selector (Electricity active; Water & Gas shown as Coming Soon) */}
      <section className="bg-white border border-[#E4E7E3] rounded-2xl p-4 sm:p-5">
        <p className="text-xs font-medium text-[#525C55] mb-3">Select Utility Meter</p>
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            className={`flex flex-col sm:flex-row items-center justify-center gap-2 min-h-[52px] px-3 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              selectedUtility === 'electricity'
                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                : 'bg-[#F6F7F5] text-[#141A16] border-[#E4E7E3]'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Electricity</span>
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="flex flex-col items-center justify-center min-h-[52px] px-2 py-2 rounded-xl border border-[#E4E7E3] bg-[#F6F7F5] text-[#525C55] opacity-70 cursor-not-allowed"
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
              <Droplets className="w-4 h-4 shrink-0" />
              Water
            </span>
            <span className="text-[11px] text-[#525C55] whitespace-nowrap">Coming soon</span>
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="flex flex-col items-center justify-center min-h-[52px] px-2 py-2 rounded-xl border border-[#E4E7E3] bg-[#F6F7F5] text-[#525C55] opacity-70 cursor-not-allowed"
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
              <Flame className="w-4 h-4 shrink-0" />
              Gas
            </span>
            <span className="text-[11px] text-[#525C55] whitespace-nowrap">Coming soon</span>
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-2xl p-4 flex items-start gap-3 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Scan couldn&apos;t complete</p>
            <p className="text-xs mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Camera Live Capture Modal/Panel */}
      {cameraOpen && (
        <section className="bg-[#141A16] text-white rounded-2xl p-4 space-y-4">
          <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] max-h-[380px] mx-auto">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={stopCamera}
              className="px-4 min-h-[44px] rounded-xl border border-white/25 text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={captureFromVideo}
              className="px-6 min-h-[44px] rounded-xl bg-[#0F766E] hover:bg-[#0D635C] text-sm font-semibold text-white cursor-pointer"
            >
              Capture Bill Photo
            </button>
          </div>
        </section>
      )}

      {/* Primary Upload & Camera Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-7 flex flex-col justify-between">
          {isExtracting ? (
            <div className="py-12 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-8 h-8 text-[#0F766E] animate-spin" />
              <p className="mt-4 text-base font-semibold text-[#141A16]">
                Reading meter numbers and billing dates…
              </p>
              <p className="mt-1 text-xs text-[#525C55] max-w-sm">
                Extracting strict JSON fields with per-field confidence scores. Automatically retries once if formatting is ambiguous.
              </p>
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-lg font-bold text-[#141A16]">Upload or Capture Photo</h2>
                <p className="mt-1 text-sm text-[#525C55]">
                  Clear, well-lit photos of the meter reading and amount summary work best (PNG, JPG, WebP).
                </p>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-2 border border-dashed border-[#CBD5E1] hover:border-[#0F766E] bg-[#F6F7F5] hover:bg-[#EEF3F1] rounded-2xl p-6 min-h-[132px] transition-colors cursor-pointer"
                  >
                    <Upload className="w-6 h-6 text-[#0F766E]" />
                    <span className="text-sm font-semibold text-[#141A16]">Upload Bill Image</span>
                    <span className="text-xs text-[#525C55]">Choose from device files</span>
                  </button>

                  <button
                    type="button"
                    onClick={openLiveCamera}
                    className="flex flex-col items-center justify-center gap-2 border border-dashed border-[#CBD5E1] hover:border-[#0F766E] bg-[#F6F7F5] hover:bg-[#EEF3F1] rounded-2xl p-6 min-h-[132px] transition-colors cursor-pointer"
                  >
                    <Camera className="w-6 h-6 text-[#0F766E]" />
                    <span className="text-sm font-semibold text-[#141A16]">Take Camera Photo</span>
                    <span className="text-xs text-[#525C55]">Rear camera capture</span>
                  </button>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#EAECE8] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#525C55]">Prefer typing numbers directly?</span>
                <button
                  type="button"
                  onClick={() =>
                    onExtracted({
                      fields: EMPTY_MANUAL_FIELDS,
                      imageDataUrl: null,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline min-h-[44px] px-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileEdit className="w-4 h-4" />
                  Enter Bill Manually
                </button>
              </div>
            </>
          )}
        </div>

        {/* Sample Bills for Instant End-to-End Demo */}
        <div className="lg:col-span-5 bg-white border border-[#E4E7E3] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#141A16]">Instant Demo Bills</h2>
          </div>
          <p className="mt-1 text-xs text-[#525C55]">
            Generates a real domestic bill image and extracts readings automatically—ready for live walkthroughs with or without external API keys.
          </p>

          <div className="mt-4 space-y-2.5">
            {SAMPLE_BILL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isExtracting}
                onClick={() => handleRunSample(preset)}
                className="w-full text-left p-3.5 rounded-xl border border-[#E4E7E3] hover:border-[#0F766E] hover:bg-[#F6F7F5] transition-colors flex items-center justify-between gap-3 min-h-[60px] disabled:opacity-50 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141A16] truncate">{preset.title}</p>
                  <p className="text-xs text-[#525C55] font-mono tabular-nums truncate">
                    {preset.subtitle}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#0F766E] whitespace-nowrap shrink-0">
                  Scan
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
