import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDeterministicTargets,
  computeRecipeNutrients,
  convertToGrams,
  emptyNutrientVector,
  getCountryRdiTargets,
  type EngineFoodItem,
} from './index';

test('convertToGrams converts metric, imperial, culinary, and discrete piece units', () => {
  assert.equal(convertToGrams(100, 'g'), 100);
  assert.equal(convertToGrams(0.5, 'kg'), 500);
  assert.ok(Math.abs(convertToGrams(4, 'oz') - 113.4) < 0.2);
  assert.ok(Math.abs(convertToGrams(1, 'lb') - 453.6) < 0.2);
  assert.equal(convertToGrams(2, 'tbsp'), 30);
  assert.equal(convertToGrams(3, 'piece', 50), 150);
});

test('getCountryRdiTargets reflects regional standards (ICMR_NIN vs USDA_NIH vs UK_SACN)', () => {
  const indiaFemale = getCountryRdiTargets('ICMR_NIN', 'female', 30);
  const usFemale = getCountryRdiTargets('USDA_NIH', 'female', 30);
  const ukMale = getCountryRdiTargets('UK_SACN', 'male', 35);

  assert.equal(indiaFemale.ironMg, 29);
  assert.equal(usFemale.ironMg, 18);
  assert.equal(ukMale.zincMg, 9.5);
});

test('computeDeterministicTargets produces hormonally safe fat floor and regional RDIs', () => {
  const t = computeDeterministicTargets({
    sex: 'female',
    age: 30,
    weightKg: 60,
    heightCm: 165,
    activityLevel: 'active',
    goalMode: 'recomp',
    countryCode: 'US',
  });
  assert.ok(t.calories >= 1300);
  assert.ok(t.fatG >= 55);
  assert.equal(t.micros.standard, 'USDA_NIH');
  assert.ok(t.hydrationMl >= 2000);
});

test('computeRecipeNutrients tracks verified vs estimated calorie provenance', () => {
  const foods: Record<string, EngineFoodItem> = {
    eggs: {
      id: 'eggs',
      provenance: 'verified_ifct',
      gramsPerPiece: 50,
      pricePer100g: 16,
      nutrientsPer100g: {
        ...emptyNutrientVector(),
        calories: 150,
        proteinG: 13,
        fatG: 11,
        zincMg: 1.3,
        vitB12Mcg: 1.1,
      },
    },
    ai_sauce: {
      id: 'ai_sauce',
      provenance: 'ai_estimated',
      pricePer100g: 20,
      nutrientsPer100g: {
        ...emptyNutrientVector(),
        calories: 100,
        fatG: 10,
      },
    },
  };

  const res = computeRecipeNutrients(
    [
      { foodId: 'eggs', quantity: 4, unit: 'piece' }, // 200g -> 300 kcal verified
      { foodId: 'ai_sauce', quantity: 100, unit: 'g' }, // 100 kcal estimated
    ],
    foods,
    1
  );

  assert.equal(res.nutrients.calories, 400);
  assert.equal(res.nutrients.proteinG, 26);
  assert.equal(res.nutrients.vitB12Mcg, 2.2);
  assert.equal(res.verifiedCaloriesPct, 75);
  assert.equal(res.estimatedCaloriesPct, 25);
});
