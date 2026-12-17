import { z } from 'zod';

const confidenceScore = z.number().min(0).max(1);

export const ExtractedBillSchema = z.object({
  document_type: z.enum(['electricity_bill', 'water_bill', 'gas_bill', 'unknown']),
  utility: z.enum(['electricity', 'water', 'gas']),
  billing_period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD'),
  billing_period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD'),
  previous_reading: z.number().nonnegative(),
  current_reading: z.number().nonnegative(),
  units_consumed: z.number().nonnegative(),
  unit: z.string().min(1).max(16),
  amount_due: z.number().nonnegative(),
  meter_number: z.string().min(1).max(64),
  confidence: z.object({
    document_type: confidenceScore,
    utility: confidenceScore,
    billing_period_start: confidenceScore,
    billing_period_end: confidenceScore,
    previous_reading: confidenceScore,
    current_reading: confidenceScore,
    units_consumed: confidenceScore,
    unit: confidenceScore,
    amount_due: confidenceScore,
    meter_number: confidenceScore,
  }),
});

export const ConfirmBillPayloadSchema = z.object({
  utility: z.enum(['electricity', 'water', 'gas']),
  document_type: z.enum(['electricity_bill', 'water_bill', 'gas_bill', 'unknown']),
  billing_period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  billing_period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  previous_reading: z.number().finite().nonnegative(),
  current_reading: z.number().finite().nonnegative(),
  units_consumed: z.number().finite().nonnegative(),
  unit: z.string().min(1).max(16),
  amount_due: z.number().finite().nonnegative(),
  meter_number: z.string().min(1).max(64),
});

export const CoachTipSchema = z.object({
  text: z.string().min(12).max(280),
  effort: z.enum(['Low', 'Medium', 'High']),
  saving_range: z.string().min(3).max(64),
});

export const CoachOutputSchema = z.object({
  tips: z.tuple([CoachTipSchema, CoachTipSchema, CoachTipSchema]),
});
