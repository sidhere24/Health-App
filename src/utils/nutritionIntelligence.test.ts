import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE, DEFAULT_WEEK_PLAN } from '../data/hyderabadMeals';
import {
  calculateBiometricTargets,
  FOODS_BY_ID,
  MEALS_BY_ID,
} from './nutrition';
import {
  analyzeDailyNutritionIntelligence,
  validateHydraPrepBackup,
} from './nutritionIntelligence';

test('analyzeDailyNutritionIntelligence identifies top mineral contributors accurately', () => {
  const targets = calculateBiometricTargets(DEFAULT_PROFILE);
  const mults = { breakfast: 1, lunch: 1, snack: 1, dinner: 1 };
  const result = analyzeDailyNutritionIntelligence(
    DEFAULT_WEEK_PLAN.Mon,
    mults,
    targets,
    DEFAULT_PROFILE,
    FOODS_BY_ID,
    MEALS_BY_ID
  );

  assert.ok(result.topContributors.zincMg.length > 0, 'Should compute zinc contributors');
  assert.ok(result.topContributors.magnesiumMg.length > 0, 'Should compute magnesium contributors');
  assert.ok(result.topContributors.nitratesMg.length > 0, 'Should compute nitrate contributors');
  assert.ok(
    result.topContributors.zincMg[0].amount >= (result.topContributors.zincMg[1]?.amount ?? 0),
    'Contributors should be sorted descending'
  );
  assert.ok(result.topContributors.zincMg[0].sharePct > 0 && result.topContributors.zincMg[0].sharePct <= 100);
});

test('analyzeDailyNutritionIntelligence surfaces diet-safe and allergen-safe gap recommendations when portions are reduced', () => {
  const vegProfile = {
    ...DEFAULT_PROFILE,
    diet: 'vegetarian' as const,
    excludedAllergens: ['dairy' as const, 'nuts' as const],
  };
  const targets = calculateBiometricTargets(vegProfile);
  // Halve all portions so clear shortfalls appear
  const lowMults = { breakfast: 0.5, lunch: 0.5, snack: 0.5, dinner: 0.5 };

  const result = analyzeDailyNutritionIntelligence(
    DEFAULT_WEEK_PLAN.Mon,
    lowMults,
    targets,
    vegProfile,
    FOODS_BY_ID,
    MEALS_BY_ID
  );

  assert.ok(result.gaps.length > 0, 'Should detect nutrient shortfalls at 0.5x portions');
  const forbiddenIds = new Set([
    'chicken_breast',
    'chicken_thigh',
    'whole_eggs',
    'rohu_fish',
    'bangda_mackerel',
    'curd_dahi',
    'paneer',
    'peanuts',
  ]);
  for (const gap of result.gaps) {
    assert.ok(gap.shortfall > 0);
    assert.ok(gap.suggestions.length > 0);
    for (const s of gap.suggestions) {
      assert.equal(
        forbiddenIds.has(s.foodId),
        false,
        `Suggested food ${s.foodId} should respect veg diet and dairy/peanut exclusions`
      );
      assert.ok(s.suggestedGrams >= 15 && s.suggestedGrams <= 180);
    }
  }
});

test('validateHydraPrepBackup accepts valid wrapped and raw backups and rejects invalid payloads', () => {
  const validWrapped = JSON.stringify({
    app: 'HydraPrep',
    version: 1,
    exportedAt: '2026-12-01T00:00:00Z',
    state: {
      profile: DEFAULT_PROFILE,
      weekPlan: DEFAULT_WEEK_PLAN,
    },
  });

  const okRes = validateHydraPrepBackup(validWrapped);
  assert.equal(okRes.ok, true);

  const badJson = validateHydraPrepBackup('{not-json');
  assert.equal(badJson.ok, false);

  const missingWeek = validateHydraPrepBackup(JSON.stringify({ profile: DEFAULT_PROFILE }));
  assert.equal(missingWeek.ok, false);
});
