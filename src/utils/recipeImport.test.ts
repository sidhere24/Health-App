import test from 'node:test';
import assert from 'node:assert/strict';
import { recipeToMeal } from './recipeImport';

test('recipeToMeal converts SpoonCharacterRecipeInfo with matched foods', () => {
  const info = {
    id: 1234,
    title: 'Garlic Chicken Stir Fry',
    readyInMinutes: 20,
    servings: 4,
    nutrition: { calories: 210, protein: 30, fat: 8, carbs: 5, fiber: 2 },
    extendedIngredients: [
      { id: 1, name: 'chicken breast', amount: 200, unit: 'g' },
      { id: 2, name: 'spinach', amount: 100, unit: 'g' },
      { id: 3, name: 'garlic', amount: 15, unit: 'g' },
      { id: 4, name: 'salt', amount: 1, unit: 'g' },
    ],
  };
  const meal = recipeToMeal(info, 'dinner');
  assert.ok(meal);
  assert.equal(meal.id, 'spoon_recipe_1234');
  assert.equal(meal.name, 'Garlic Chicken Stir Fry');
  assert.equal(meal.slot, 'dinner');
  assert.ok(meal.ingredients.some((i) => i.foodId === 'chicken_breast' && i.grams === 200));
  assert.ok(meal.ingredients.some((i) => i.foodId === 'spinach' && i.grams === 100));
  // Salt isn't in the HydroPrep foods catalog — filtered out.
  assert.ok(!meal.ingredients.some((i) => i.foodId === 'salt'));
});

test('recipeToMeal converts US/imperial/culinary units accurately per serving', () => {
  const info = {
    id: 9876,
    title: 'Atlantic Chicken & Oats Power Bowl',
    readyInMinutes: 15,
    servings: 2,
    nutrition: { calories: 540, protein: 42, fat: 14, carbs: 52, fiber: 8 },
    extendedIngredients: [
      { id: 1, name: 'chicken breast', amount: 12, unit: 'ounces' },
      { id: 2, name: 'oats', amount: 2, unit: 'cups' },
      { id: 3, name: 'spinach', amount: 4, unit: 'tablespoons' },
    ],
  };
  const meal = recipeToMeal(info, 'lunch');
  assert.ok(meal);
  const chicken = meal.ingredients.find((i) => i.foodId === 'chicken_breast');
  const oats = meal.ingredients.find((i) => i.foodId === 'rolled_oats');
  const spinach = meal.ingredients.find((i) => i.foodId === 'spinach');
  // 12 oz = 340.19g / 2 servings = 170g
  assert.ok(chicken && chicken.grams >= 168 && chicken.grams <= 172);
  // 2 cups = 480g / 2 servings = 240g
  assert.ok(oats && oats.grams === 240);
  // 4 tbsp = 60g / 2 servings = 30g
  assert.ok(spinach && spinach.grams === 30);
});

test('recipeToMeal returns null when no ingredients match', () => {
  const info = {
    id: 5,
    title: 'Fancy Dessert',
    nutrition: { calories: 1 },
    extendedIngredients: [{ id: 9, name: 'magic dust', amount: 10, unit: 'g' }],
  };
  assert.equal(recipeToMeal(info, 'lunch'), null);
});
