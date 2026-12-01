import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import { ENTITLEMENT_MATRIX } from '../../packages/domain/src/index.ts';
import type { V1Store } from '../v1/store.ts';

export type AiOperationKind = 'plan' | 'voice' | 'photo' | 'lab';

export class AiOrchestratorError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 500, code = 'AI_ERROR') {
    super(message);
    this.name = 'AiOrchestratorError';
    this.status = status;
    this.code = code;
  }
}

export interface AiProviderGenerateParams {
  model: string;
  systemInstruction?: string;
  contents: unknown;
  responseSchema?: unknown;
  temperature?: number;
  maxOutputTokens?: number;
  useThinkingLow?: boolean;
}

export interface AiProvider {
  generateJsonText(params: AiProviderGenerateParams): Promise<string>;
}

export function getConfiguredGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

export function stripPiiFromPrompt(input: string): string {
  return input
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\b(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)?\d{3}[\s-]?\d{4,6}\b/g, '[REDACTED_PHONE]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]')
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, '[REDACTED_AADHAAR]');
}

export function createGeminiProvider(): AiProvider | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'hydraprep-api/2.0',
      },
    },
  });

  return {
    async generateJsonText(params: AiProviderGenerateParams): Promise<string> {
      const response = await client.models.generateContent({
        model: params.model,
        contents: params.contents as never,
        config: {
          ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
          responseMimeType: 'application/json',
          ...(params.responseSchema ? { responseSchema: params.responseSchema as never } : {}),
          ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
          ...(typeof params.maxOutputTokens === 'number'
            ? { maxOutputTokens: params.maxOutputTokens }
            : {}),
          ...(params.useThinkingLow
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      return (response.text ?? '').trim();
    },
  };
}

export interface OrchestratorOptions {
  providerFactory?: () => AiProvider | null;
  store?: V1Store;
  timeoutMs?: number;
  maxRetries?: number;
}

export class AiOrchestrator {
  private readonly providerFactory: () => AiProvider | null;
  private readonly store?: V1Store;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(options: OrchestratorOptions = {}) {
    this.providerFactory = options.providerFactory ?? createGeminiProvider;
    this.store = options.store;
    this.timeoutMs = options.timeoutMs ?? 25_000;
    this.maxRetries = options.maxRetries ?? 1;
  }

  enforceQuota(userId: string | undefined, operation: AiOperationKind): void {
    if (!userId || !this.store) return;
    const { subscription } = this.store.getSubscription(userId);
    const entitlements = ENTITLEMENT_MATRIX[subscription.tier];

    if (operation === 'plan' && subscription.aiPlansUsed >= entitlements.aiPlansPerMonth) {
      throw new AiOrchestratorError(
        `Monthly AI meal plan quota (${entitlements.aiPlansPerMonth}) reached for the ${subscription.tier} tier.`,
        429,
        'QUOTA_EXCEEDED'
      );
    }
    if (
      (operation === 'voice' || operation === 'photo') &&
      subscription.aiVoiceUsed >=
        Math.max(entitlements.aiVoiceLogsPerDay, entitlements.aiPhotoLogsPerDay)
    ) {
      throw new AiOrchestratorError(
        `Daily AI quick-log quota reached for the ${subscription.tier} tier.`,
        429,
        'QUOTA_EXCEEDED'
      );
    }
    if (operation === 'lab' && subscription.aiLabUsed >= entitlements.labAnalysesPerMonth) {
      throw new AiOrchestratorError(
        entitlements.labAnalysesPerMonth === 0
          ? 'AI lab insight analysis requires a Premium or Pro plan.'
          : `Monthly AI lab insight quota (${entitlements.labAnalysesPerMonth}) reached.`,
        entitlements.labAnalysesPerMonth === 0 ? 402 : 429,
        'QUOTA_EXCEEDED'
      );
    }
  }

  async runStructuredJson<T>(input: {
    operation: AiOperationKind;
    schema: z.ZodType<T>;
    promptText?: string;
    contents: unknown;
    systemInstruction?: string;
    responseSchema?: unknown;
    temperature?: number;
    maxOutputTokens?: number;
    useThinkingLow?: boolean;
    userId?: string;
  }): Promise<T> {
    this.enforceQuota(input.userId, input.operation);

    const provider = this.providerFactory();
    if (!provider) {
      throw new AiOrchestratorError(
        'Gemini API key is not configured on this server.',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    const model = getConfiguredGeminiModel();
    const sanitizedContents =
      typeof input.contents === 'string'
        ? stripPiiFromPrompt(input.contents)
        : input.contents;

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const rawText = await Promise.race([
          provider.generateJsonText({
            model,
            contents: sanitizedContents,
            systemInstruction: input.systemInstruction,
            responseSchema: input.responseSchema,
            temperature: input.temperature,
            maxOutputTokens: input.maxOutputTokens,
            useThinkingLow: input.useThinkingLow,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new AiOrchestratorError('AI request timed out.', 504, 'AI_TIMEOUT')),
              this.timeoutMs
            )
          ),
        ]);

        if (!rawText) {
          throw new AiOrchestratorError('AI provider returned an empty response.', 502, 'AI_EMPTY');
        }

        const cleanJson = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();

        let parsed: unknown;
        try {
          parsed = JSON.parse(cleanJson);
        } catch {
          throw new AiOrchestratorError(
            'AI provider returned malformed JSON.',
            502,
            'AI_MALFORMED_JSON'
          );
        }

        const validated = input.schema.safeParse(parsed);
        if (!validated.success) {
          throw new AiOrchestratorError(
            `AI output failed schema validation: ${validated.error.issues[0]?.message ?? 'invalid shape'}`,
            502,
            'AI_SCHEMA_INVALID'
          );
        }

        if (input.userId && this.store) {
          this.store.incrementAiUsage(input.userId, input.operation);
          this.store.appendAuditLog(
            input.userId,
            `AI_${input.operation.toUpperCase()}_RUN`,
            `model=${model}`
          );
        }

        return validated.data;
      } catch (err) {
        lastError = err;
        if (err instanceof AiOrchestratorError && (err.status === 402 || err.status === 429 || err.status === 503)) {
          throw err;
        }
      }
    }

    if (lastError instanceof AiOrchestratorError) throw lastError;
    const message = lastError instanceof Error ? lastError.message : String(lastError);
    throw new AiOrchestratorError(message, 500, 'AI_UPSTREAM_ERROR');
  }
}

export const AiWeeklyPlanSchema = z.object({
  plan: z.record(
    z.string(),
    z.object({
      breakfast: z.string(),
      lunch: z.string(),
      snack: z.string(),
      dinner: z.string(),
    })
  ),
  notes: z.array(z.string()).optional(),
});

export const AiPhotoOutputSchema = z.object({
  foods: z
    .array(
      z.object({
        name: z.string(),
        grams: z.number().min(0),
      })
    )
    .default([]),
  note: z.string().optional(),
});

export const AiVoiceOutputSchema = z.object({
  action: z.enum(['consume', 'plan', 'none']),
  mealId: z.string().optional(),
  note: z.string().optional(),
});
