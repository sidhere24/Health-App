import assert from 'node:assert/strict';
import test from 'node:test';
import { findSmartFoodSubstitutions, type SubstitutableFood } from './substitutions.ts';

const CATALOG: SubstitutableFood[] = [
  {
    id: 'chicken_breast',
    name: 'Chicken Breast',
    localName: 'Chicken',
    primaryPathway: 'Testosterone & Steroidogenesis',
    per100g: { calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6, zincMg: 1, magnesiumMg: 29, seleniumMcg: 27, nitratesMg: 0 },
  },
  {
    id: 'paneer',
    name: 'Low-Fat Paneer',
    localName: 'Paneer',
    primaryPathway: 'Testosterone & Steroidogenesis',
    per100g: { calories: 210, proteinG: 18, carbsG: 3, fatG: 14, zincMg: 2.2, magnesiumMg: 25, seleniumMcg: 12, nitratesMg: 0 },
  },
  {
    id: 'tofu',
    name: 'Firm Tofu',
    localName: 'Soya Paneer',
    primaryPathway: 'Cortisol & Stress Recovery',
    per100g: { calories: 144, proteinG: 15, carbsG: 3.5, fatG: 8, zincMg: 1.5, magnesiumMg: 45, seleniumMcg: 17, nitratesMg: 0 },
  },
];

test('findSmartFoodSubstitutions returns safe vegetarian swaps with equivalent grams', () => {
  const dairyAllergicSafety = (f: SubstitutableFood) => f.id !== 'paneer';
  const matches = findSmartFoodSubstitutions(CATALOG[0], CATALOG, {
    baseGrams: 100,
    isSafe: dairyAllergicSafety,
  });

  assert.equal(matches.length, 1);
  assert.equal(matches[0].food.id, 'tofu');
  // 100g chicken (31g protein) -> tofu (15g/100g) => ~205g
  assert.ok(matches[0].equivalentGrams >= 195 && matches[0].equivalentGrams <= 215);
});
