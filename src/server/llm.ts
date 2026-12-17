import { GoogleGenAI } from '@google/genai';
import { CoachOutputSchema, ExtractedBillSchema } from '../shared/schemas.ts';
import type { CoachComputedFacts, CoachResponse, ExtractedBillFields } from '../shared/types.ts';

let upstreamRateLimitedUntil = 0;

function getProviderConfig(): {
  provider: 'anthropic' | 'gemini' | 'none';
  anthropicKey?: string;
  anthropicModel: string;
  geminiKey?: string;
  geminiModel: string;
} {
  const explicit = (process.env.LLM_PROVIDER || '').trim().toLowerCase();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const anthropicModel = process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-4-5';
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

  if (explicit === 'anthropic' && anthropicKey) {
    return { provider: 'anthropic', anthropicKey, anthropicModel, geminiKey, geminiModel };
  }
  if (explicit === 'gemini' && geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return { provider: 'gemini', anthropicKey, anthropicModel, geminiKey, geminiModel };
  }
  if (anthropicKey) {
    return { provider: 'anthropic', anthropicKey, anthropicModel, geminiKey, geminiModel };
  }
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return { provider: 'gemini', anthropicKey, anthropicModel, geminiKey, geminiModel };
  }
  return { provider: 'none', anthropicModel, geminiModel };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function isNonRetryableApiError(message: string): boolean {
  return (
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('Rate limit') ||
    message.includes('401') ||
    message.includes('403') ||
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('timed out')
  );
}

const EXTRACTION_SYSTEM_PROMPT = `You are a strict utility-bill OCR extraction engine.
Inspect the attached image and return STRICT JSON only—no markdown, no explanation, no extra keys.
Indian receipts often print dates as DD/MM/YY or DD/MMM/YY (e.g. 02/10/26 = 2026-10-02, 06/Sep/23 = 2023-09-06) — convert all dates to YYYY-MM-DD.
Always extract the current billing cycle meter readings and Units consumed, ignoring historical FY true-up or arrears lines.
Schema:
{
  "document_type": "electricity_bill" | "water_bill" | "gas_bill" | "unknown",
  "utility": "electricity" | "water" | "gas",
  "billing_period_start": "YYYY-MM-DD",
  "billing_period_end": "YYYY-MM-DD",
  "previous_reading": number,
  "current_reading": number,
  "units_consumed": number,
  "unit": "kWh" | "kL" | "SCM",
  "amount_due": number,
  "meter_number": string,
  "confidence": {
    "document_type": number (0..1),
    "utility": number (0..1),
    "billing_period_start": number (0..1),
    "billing_period_end": number (0..1),
    "previous_reading": number (0..1),
    "current_reading": number (0..1),
    "units_consumed": number (0..1),
    "unit": number (0..1),
    "amount_due": number (0..1),
    "meter_number": number (0..1)
  }
}
If a date, meter number, or reading is obscured or missing, give your best value and set a low confidence score (e.g. 0.4).`;

const EXTRACTION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    document_type: { type: 'string', enum: ['electricity_bill', 'water_bill', 'gas_bill', 'unknown'] },
    utility: { type: 'string', enum: ['electricity', 'water', 'gas'] },
    billing_period_start: { type: 'string' },
    billing_period_end: { type: 'string' },
    previous_reading: { type: 'number' },
    current_reading: { type: 'number' },
    units_consumed: { type: 'number' },
    unit: { type: 'string' },
    amount_due: { type: 'number' },
    meter_number: { type: 'string' },
    confidence: {
      type: 'object',
      properties: {
        document_type: { type: 'number' },
        utility: { type: 'number' },
        billing_period_start: { type: 'number' },
        billing_period_end: { type: 'number' },
        previous_reading: { type: 'number' },
        current_reading: { type: 'number' },
        units_consumed: { type: 'number' },
        unit: { type: 'number' },
        amount_due: { type: 'number' },
        meter_number: { type: 'number' },
      },
      required: [
        'document_type',
        'utility',
        'billing_period_start',
        'billing_period_end',
        'previous_reading',
        'current_reading',
        'units_consumed',
        'unit',
        'amount_due',
        'meter_number',
      ],
    },
  },
  required: [
    'document_type',
    'utility',
    'billing_period_start',
    'billing_period_end',
    'previous_reading',
    'current_reading',
    'units_consumed',
    'unit',
    'amount_due',
    'meter_number',
    'confidence',
  ],
};

async function callAnthropicVision(params: {
  apiKey: string;
  model: string;
  base64Data: string;
  mimeType: string;
  promptText: string;
  systemPrompt: string;
}): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(12000),
    headers: {
      'content-type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 1024,
      system: params.systemPrompt,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: params.mimeType,
                data: params.base64Data,
              },
            },
            {
              type: 'text',
              text: params.promptText,
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error ${res.status}: ${errText}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  return data.content?.find((c) => c.type === 'text')?.text ?? '';
}

async function callGeminiVision(params: {
  apiKey: string;
  model: string;
  base64Data: string;
  mimeType: string;
  promptText: string;
  systemPrompt: string;
}): Promise<string> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 10000,
    },
  });

  const interaction = await withTimeout(
    ai.interactions.create({
      model: params.model,
      system_instruction: params.systemPrompt,
      generation_config: { thinking_level: 'low' },
      input: [
        {
          type: 'image',
          mime_type: params.mimeType,
          data: params.base64Data,
        },
        {
          type: 'text',
          text: params.promptText,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EXTRACTION_JSON_SCHEMA,
      },
      store: false,
    }),
    12000,
    'Vision extraction',
  );

  return interaction.output_text ?? '';
}

export function isDemoMode(): boolean {
  return getProviderConfig().provider === 'none';
}

const DEMO_SAMPLE_EXTRACTIONS: Record<string, ExtractedBillFields> = {
  'sample-real-tsspdcl': {
    document_type: 'electricity_bill',
    utility: 'electricity',
    billing_period_start: '2023-08-05',
    billing_period_end: '2023-09-06',
    previous_reading: 4216,
    current_reading: 4366,
    units_consumed: 150,
    unit: 'kWh',
    amount_due: 710,
    meter_number: 'TS-1B-050',
    confidence: {
      document_type: 0.98,
      utility: 0.99,
      billing_period_start: 0.95,
      billing_period_end: 0.95,
      previous_reading: 0.96,
      current_reading: 0.86,
      units_consumed: 0.97,
      unit: 0.99,
      amount_due: 0.98,
      meter_number: 0.45,
    },
  },
  'sample-accepted': {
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
      document_type: 0.98,
      utility: 0.99,
      billing_period_start: 0.93,
      billing_period_end: 0.94,
      previous_reading: 0.96,
      current_reading: 0.97,
      units_consumed: 0.98,
      unit: 0.99,
      amount_due: 0.78,
      meter_number: 0.95,
    },
  },
  'sample-v8-flag': {
    document_type: 'electricity_bill',
    utility: 'electricity',
    billing_period_start: '2026-11-01',
    billing_period_end: '2026-11-30',
    previous_reading: 4120,
    current_reading: 4240,
    units_consumed: 120,
    unit: 'kWh',
    amount_due: 519,
    meter_number: 'KA-BES-492018',
    confidence: {
      document_type: 0.97,
      utility: 0.99,
      billing_period_start: 0.92,
      billing_period_end: 0.93,
      previous_reading: 0.95,
      current_reading: 0.96,
      units_consumed: 0.91,
      unit: 0.99,
      amount_due: 0.89,
      meter_number: 0.95,
    },
  },
  'sample-v3-reject': {
    document_type: 'electricity_bill',
    utility: 'electricity',
    billing_period_start: '2026-11-01',
    billing_period_end: '2026-11-30',
    previous_reading: 4120,
    current_reading: 4300,
    units_consumed: 260,
    unit: 'kWh',
    amount_due: 1371,
    meter_number: 'KA-BES-492018',
    confidence: {
      document_type: 0.97,
      utility: 0.98,
      billing_period_start: 0.91,
      billing_period_end: 0.92,
      previous_reading: 0.95,
      current_reading: 0.94,
      units_consumed: 0.68,
      unit: 0.99,
      amount_due: 0.86,
      meter_number: 0.94,
    },
  },
  'sample-v1-reject': {
    document_type: 'electricity_bill',
    utility: 'electricity',
    billing_period_start: '2026-11-01',
    billing_period_end: '2026-11-30',
    previous_reading: 4400,
    current_reading: 4320,
    units_consumed: 80,
    unit: 'kWh',
    amount_due: 355,
    meter_number: 'KA-BES-492018',
    confidence: {
      document_type: 0.96,
      utility: 0.98,
      billing_period_start: 0.9,
      billing_period_end: 0.91,
      previous_reading: 0.72,
      current_reading: 0.74,
      units_consumed: 0.88,
      unit: 0.99,
      amount_due: 0.85,
      meter_number: 0.94,
    },
  },
};

export async function extractBillWithRetry(params: {
  base64Data: string;
  mimeType: string;
  samplePresetId?: string;
}): Promise<
  | { ok: true; data: ExtractedBillFields; attempts: number; provider: string }
  | { ok: false; fallbackManual: true; demoMode?: boolean; error: string; attempts: number }
> {
  // Built-in Instant Demo Bills resolve deterministically in <20ms so demo walkthroughs never stall on API rate limits
  if (params.samplePresetId && DEMO_SAMPLE_EXTRACTIONS[params.samplePresetId]) {
    const validated = ExtractedBillSchema.parse(
      DEMO_SAMPLE_EXTRACTIONS[params.samplePresetId],
    );
    return {
      ok: true,
      data: validated,
      attempts: 1,
      provider: 'demo',
    };
  }

  const cfg = getProviderConfig();
  if (cfg.provider === 'none') {
    return {
      ok: false,
      fallbackManual: true,
      demoMode: true,
      error:
        'Demo mode active (no external Vision API key). Review or adjust the pre-filled readings alongside your uploaded bill photo.',
      attempts: 0,
    };
  }

  if (Date.now() < upstreamRateLimitedUntil) {
    return {
      ok: false,
      fallbackManual: true,
      demoMode: true,
      error:
        'Live Vision API quota is currently exhausted. Switched immediately to manual review beside your uploaded photo.',
      attempts: 0,
    };
  }

  let lastError = 'Extraction returned invalid JSON.';
  const maxAttempts = 2; // Initial attempt + 1 retry ONLY for invalid JSON/schema

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const promptText =
      attempt === 1
        ? 'Extract all utility bill fields and per-field confidence scores (0 to 1) as strict JSON.'
        : `Previous output failed JSON schema validation (${lastError}). Return ONLY valid JSON matching the exact schema with YYYY-MM-DD dates and numeric readings.`;

    try {
      const rawText =
        cfg.provider === 'anthropic'
          ? await callAnthropicVision({
              apiKey: cfg.anthropicKey!,
              model: cfg.anthropicModel,
              base64Data: params.base64Data,
              mimeType: params.mimeType,
              promptText,
              systemPrompt: EXTRACTION_SYSTEM_PROMPT,
            })
          : await callGeminiVision({
              apiKey: cfg.geminiKey!,
              model: cfg.geminiModel,
              base64Data: params.base64Data,
              mimeType: params.mimeType,
              promptText,
              systemPrompt: EXTRACTION_SYSTEM_PROMPT,
            });

      const cleaned = stripJsonFences(rawText);
      const parsed = JSON.parse(cleaned);
      const validated = ExtractedBillSchema.safeParse(parsed);

      if (validated.success) {
        return {
          ok: true,
          data: validated.data,
          attempts: attempt,
          provider: cfg.provider,
        };
      }
      lastError = validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Vision extraction failed';
      if (isNonRetryableApiError(lastError)) {
        if (lastError.includes('429') || lastError.includes('RESOURCE_EXHAUSTED')) {
          upstreamRateLimitedUntil = Date.now() + 60_000;
        }
        return {
          ok: false,
          fallbackManual: true,
          demoMode: true,
          error:
            lastError.includes('429') || lastError.includes('RESOURCE_EXHAUSTED')
              ? 'Live Vision API daily quota reached. Switched immediately to manual review beside your uploaded photo.'
              : `Vision scan timed out or returned an API error (${lastError}). Enter or adjust fields below.`,
          attempts: attempt,
        };
      }
    }
  }

  return {
    ok: false,
    fallbackManual: true,
    error: `Automatic scan needed manual review after ${maxAttempts} attempts (${lastError}).`,
    attempts: maxAttempts,
  };
}

const COACH_JSON_SCHEMA = {
  type: 'object',
  properties: {
    tips: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          effort: { type: 'string', enum: ['Low', 'Medium', 'High'] },
          saving_range: { type: 'string' },
        },
        required: ['text', 'effort', 'saving_range'],
      },
    },
  },
  required: ['tips'],
};

export async function generateCoachAdvice(facts: CoachComputedFacts): Promise<CoachResponse> {
  const cfg = getProviderConfig();
  const fallbackTips: CoachResponse['tips'] = [
    {
      text: facts.tipOptions[0].fallback_text,
      effort: facts.tipOptions[0].effort,
      saving_range: facts.tipOptions[0].saving_range,
    },
    {
      text: facts.tipOptions[1].fallback_text,
      effort: facts.tipOptions[1].effort,
      saving_range: facts.tipOptions[1].saving_range,
    },
    {
      text: facts.tipOptions[2].fallback_text,
      effort: facts.tipOptions[2].effort,
      saving_range: facts.tipOptions[2].saving_range,
    },
  ];

  if (cfg.provider === 'none' || Date.now() < upstreamRateLimitedUntil) {
    return { tips: fallbackTips, source: 'rule_fallback', factsUsed: facts };
  }

  const systemPrompt = `You are a concise household energy coach.
You receive ONLY pre-computed facts from our accounting engine.
NEVER perform math or invent savings estimates.
Write 3 practical tips tailored to the computed facts.
For each tip (index 0, 1, 2), you MUST copy the exact "effort" and "saving_range" string from facts.tipOptions[index].
Return STRICT JSON: {"tips": [{"text": "...", "effort": "...", "saving_range": "..."}, ...]}.`;

  const userPrompt = `Computed household facts:\n${JSON.stringify(facts, null, 2)}`;

  try {
    let rawText = '';
    if (cfg.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          'content-type': 'application/json',
          'x-api-key': cfg.anthropicKey!,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: cfg.anthropicModel,
          max_tokens: 700,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic coach error ${res.status}`);
      const data = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
      rawText = data.content?.find((c) => c.type === 'text')?.text ?? '';
    } else {
      const ai = new GoogleGenAI({
        apiKey: cfg.geminiKey!,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
          timeout: 8000,
        },
      });
      const interaction = await withTimeout(
        ai.interactions.create({
          model: cfg.geminiModel,
          system_instruction: systemPrompt,
          generation_config: { thinking_level: 'low' },
          input: userPrompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: COACH_JSON_SCHEMA,
          },
          store: false,
        }),
        9000,
        'Coach generation',
      );
      rawText = interaction.output_text ?? '';
    }

    const parsed = JSON.parse(stripJsonFences(rawText));
    const validated = CoachOutputSchema.safeParse(parsed);
    if (!validated.success) {
      return { tips: fallbackTips, source: 'rule_fallback', factsUsed: facts };
    }

    const allowedRanges = new Set(facts.tipOptions.map((o) => o.saving_range));
    const alignedTips: CoachResponse['tips'] = [
      {
        text: validated.data.tips[0].text,
        effort: facts.tipOptions[0].effort,
        saving_range: allowedRanges.has(validated.data.tips[0].saving_range)
          ? validated.data.tips[0].saving_range
          : facts.tipOptions[0].saving_range,
      },
      {
        text: validated.data.tips[1].text,
        effort: facts.tipOptions[1].effort,
        saving_range: allowedRanges.has(validated.data.tips[1].saving_range)
          ? validated.data.tips[1].saving_range
          : facts.tipOptions[1].saving_range,
      },
      {
        text: validated.data.tips[2].text,
        effort: facts.tipOptions[2].effort,
        saving_range: allowedRanges.has(validated.data.tips[2].saving_range)
          ? validated.data.tips[2].saving_range
          : facts.tipOptions[2].saving_range,
      },
    ];

    return { tips: alignedTips, source: 'llm', factsUsed: facts };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      upstreamRateLimitedUntil = Date.now() + 60_000;
    }
    return { tips: fallbackTips, source: 'rule_fallback', factsUsed: facts };
  }
}
