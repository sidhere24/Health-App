import assert from 'node:assert/strict';
import test from 'node:test';
import { computeDeterministicTargets } from '../../../../packages/nutrition-engine/src/index.ts';
import { createMemoryQueueDriver, OfflineSyncEngine } from './offlineQueue.ts';

test('OfflineSyncEngine queues offline food logs and flushes cleanly when network recovers', async () => {
  const driver = createMemoryQueueDriver();
  const engine = new OfflineSyncEngine(driver);

  await engine.enqueueLog({
    day: 'Mon',
    slot: 'breakfast',
    mealName: 'Overnight Curd Oats',
    servings: 1,
    calories: 480,
    proteinG: 28,
    carbsG: 58,
    fatG: 14,
    source: 'voice',
    provenance: 'VERIFIED_CATALOG',
  });

  await engine.enqueueLog({
    day: 'Mon',
    slot: 'lunch',
    mealName: 'Chicken & Spinach Bowl',
    servings: 1,
    calories: 620,
    proteinG: 48,
    carbsG: 52,
    fatG: 20,
    source: 'photo',
    provenance: 'AI_ESTIMATE',
  });

  assert.equal(await engine.pendingCount(), 2);

  // First flush fails transiently for 2nd item
  let callIndex = 0;
  const firstPass = await engine.flushQueue(async () => {
    callIndex += 1;
    if (callIndex === 2) throw new Error('Network offline');
  });
  assert.equal(firstPass.synced, 1);
  assert.equal(firstPass.remaining, 1);

  // Second pass finishes cleanly
  const secondPass = await engine.flushQueue(async () => undefined);
  assert.equal(secondPass.synced, 1);
  assert.equal(secondPass.remaining, 0);
});

test('Mobile app shares deterministic nutrition engine calculations with web & backend', () => {
  const inTargets = computeDeterministicTargets({
    sex: 'female',
    age: 29,
    weightKg: 62,
    heightCm: 164,
    activityLevel: 'active',
    goalMode: 'recomp',
    countryCode: 'IN',
  });
  const usTargets = computeDeterministicTargets({
    sex: 'female',
    age: 29,
    weightKg: 62,
    heightCm: 164,
    activityLevel: 'active',
    goalMode: 'recomp',
    countryCode: 'US',
  });

  assert.equal(inTargets.calories, usTargets.calories);
  assert.notEqual(inTargets.micros.standard, usTargets.micros.standard);
  assert.equal(inTargets.micros.standard, 'ICMR_NIN');
  assert.equal(usTargets.micros.standard, 'USDA_NIH');
});
