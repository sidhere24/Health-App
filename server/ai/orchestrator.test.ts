import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { V1Store } from '../v1/store.ts';
import {
  AiOrchestrator,
  AiOrchestratorError,
  stripPiiFromPrompt,
} from './orchestrator.ts';

test('stripPiiFromPrompt redacts emails, phone numbers, SSN and Aadhaar numbers', () => {
  const dirty =
    'Analyze profile for aria@example.com phone +1-415-555-0199 id 123-45-6789 uid 1234 5678 9012';
  const clean = stripPiiFromPrompt(dirty);
  assert(!clean.includes('aria@example.com'));
  assert(!clean.includes('555-0199'));
  assert(!clean.includes('123-45-6789'));
  assert(!clean.includes('1234 5678 9012'));
  assert(clean.includes('[REDACTED_EMAIL]'));
});

test('AiOrchestrator retries malformed JSON once and validates schema cleanly', async () => {
  let calls = 0;
  const orchestrator = new AiOrchestrator({
    maxRetries: 1,
    providerFactory: () => ({
      async generateJsonText() {
        calls += 1;
        if (calls === 1) return '{not valid json';
        return '{"action":"consume","mealId":"bf_oats","note":"Logged oats"}';
      },
    }),
  });

  const result = await orchestrator.runStructuredJson({
    operation: 'voice',
    schema: z.object({
      action: z.enum(['consume', 'plan', 'none']),
      mealId: z.string().optional(),
      note: z.string().optional(),
    }),
    contents: 'I ate oats',
  });

  assert.equal(calls, 2);
  assert.equal(result.action, 'consume');
  assert.equal(result.mealId, 'bf_oats');
});

test('AiOrchestrator enforces subscription quotas and meters successful runs', async () => {
  const store = new V1Store({ mode: 'memory' });
  const user = store.createUser({
    id: 'usr_quota',
    email: 'quota@hydraprep.test',
    displayName: 'Quota Tester',
    passwordHash: null,
  });

  const orchestrator = new AiOrchestrator({
    store,
    maxRetries: 0,
    providerFactory: () => ({
      async generateJsonText() {
        return '{"foods":[{"name":"spinach","grams":80}],"note":"green bowl"}';
      },
    }),
  });

  // Free tier allows 1 plan/mo and 2 voice/photo logs/day
  await orchestrator.runStructuredJson({
    operation: 'photo',
    schema: z.object({
      foods: z.array(z.object({ name: z.string(), grams: z.number() })),
      note: z.string().optional(),
    }),
    contents: 'photo-1',
    userId: user.id,
  });

  await orchestrator.runStructuredJson({
    operation: 'photo',
    schema: z.object({
      foods: z.array(z.object({ name: z.string(), grams: z.number() })),
      note: z.string().optional(),
    }),
    contents: 'photo-2',
    userId: user.id,
  });

  await assert.rejects(
    () =>
      orchestrator.runStructuredJson({
        operation: 'photo',
        schema: z.object({
          foods: z.array(z.object({ name: z.string(), grams: z.number() })),
          note: z.string().optional(),
        }),
        contents: 'photo-3',
        userId: user.id,
      }),
    (err: unknown) => err instanceof AiOrchestratorError && err.status === 429
  );
});

test('AiOrchestrator fails with 504 on timeout', async () => {
  const orchestrator = new AiOrchestrator({
    timeoutMs: 25,
    maxRetries: 0,
    providerFactory: () => ({
      async generateJsonText() {
        await new Promise((r) => setTimeout(r, 120));
        return '{}';
      },
    }),
  });

  await assert.rejects(
    () =>
      orchestrator.runStructuredJson({
        operation: 'voice',
        schema: z.object({}),
        contents: 'hello',
      }),
    (err: unknown) => err instanceof AiOrchestratorError && err.status === 504
  );
});
