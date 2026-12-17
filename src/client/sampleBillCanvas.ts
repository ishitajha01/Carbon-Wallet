export interface SampleBillPreset {
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  utilityName: string;
  meterNumber: string;
  periodStart: string;
  periodEnd: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  amountDue: number;
}

export const SAMPLE_BILL_PRESETS: SampleBillPreset[] = [
  {
    id: 'sample-real-tsspdcl',
    title: 'Real TSSPDCL Bill (150 kWh)',
    subtitle: '4216 → 4366 · ₹710 · Aug–Sep 2023 (53.1% drop)',
    imageUrl: '/assets/aistudio/image_f71f5653.png',
    utilityName: 'TSSPDCL CAT 1B(i) DOMESTIC',
    meterNumber: 'TS-1B-050',
    periodStart: '2023-08-05',
    periodEnd: '2023-09-06',
    previousReading: 4216,
    currentReading: 4366,
    unitsConsumed: 150,
    amountDue: 710,
  },
  {
    id: 'sample-accepted',
    title: 'Standard 22.5% Reduction',
    subtitle: '248 kWh · Nov 2026 · Passes V1–V8',
    utilityName: 'BESCOM DOMESTIC ELECTRICITY BILL',
    meterNumber: 'KA-BES-492018',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    previousReading: 4120,
    currentReading: 4368,
    unitsConsumed: 248,
    amountDue: 1286,
  },
  {
    id: 'sample-v8-flag',
    title: 'Extreme 62.5% Drop (V8 Hold)',
    subtitle: '120 kWh · Nov 2026 · Flags V8 anomaly',
    utilityName: 'BESCOM DOMESTIC ELECTRICITY BILL',
    meterNumber: 'KA-BES-492018',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    previousReading: 4120,
    currentReading: 4240,
    unitsConsumed: 120,
    amountDue: 519,
  },
  {
    id: 'sample-v3-reject',
    title: 'Meter Mismatch (V3 Reject)',
    subtitle: 'Diff 180 vs 260 billed · Triggers V3',
    utilityName: 'BESCOM DOMESTIC ELECTRICITY BILL',
    meterNumber: 'KA-BES-492018',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    previousReading: 4120,
    currentReading: 4300,
    unitsConsumed: 260,
    amountDue: 1371,
  },
  {
    id: 'sample-v1-reject',
    title: 'Backwards Meter (V1 Reject)',
    subtitle: '4400 → 4320 reading · Triggers V1',
    utilityName: 'BESCOM DOMESTIC ELECTRICITY BILL',
    meterNumber: 'KA-BES-492018',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    previousReading: 4400,
    currentReading: 4320,
    unitsConsumed: 80,
    amountDue: 355,
  },
];

export function renderSampleBillImage(preset: SampleBillPreset): string {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper background
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle paper border
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  // Header band
  ctx.fillStyle = '#0F766E';
  ctx.fillRect(24, 24, canvas.width - 48, 108);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(preset.utilityName, 54, 72);
  ctx.font = '17px monospace';
  ctx.fillText('CONSUMER COPY · LT-2(A) RESIDENTIAL TARIFF', 54, 104);

  // Account & Meter rows
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('CONSUMER & METER DETAILS', 54, 182);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(54, 196);
  ctx.lineTo(706, 196);
  ctx.stroke();

  const rows: Array<[string, string]> = [
    ['Account Holder', 'Maple 5A · Greenwood Enclave'],
    ['Meter Number', preset.meterNumber],
    ['Utility Type', 'Electricity (1-Phase)'],
    ['Billing Period Start', preset.periodStart],
    ['Billing Period End', preset.periodEnd],
    ['Previous Reading', `${preset.previousReading} kWh`],
    ['Current Reading', `${preset.currentReading} kWh`],
    ['Units Consumed', `${preset.unitsConsumed} kWh`],
    ['Total Amount Due', `INR ${preset.amountDue.toFixed(2)}`],
  ];

  let y = 246;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#475569';
    ctx.font = '18px sans-serif';
    ctx.fillText(label, 54, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(value, 706, y);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(54, y + 18);
    ctx.lineTo(706, y + 18);
    ctx.stroke();

    y += 58;
  }

  // Amount highlight box
  ctx.fillStyle = '#ECFEFF';
  ctx.fillRect(54, 770, 652, 92);
  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 770, 652, 92);

  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('NET PAYABLE BEFORE DUE DATE', 78, 808);
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`INR ${preset.amountDue.toFixed(2)}`, 682, 826);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#64748B';
  ctx.font = '15px monospace';
  ctx.fillText('DOC TYPE: ELECTRICITY BILL · GENERATED DIGITAL RECEIPT', 54, 902);

  return canvas.toDataURL('image/png');
}
