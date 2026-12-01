import { convertToGrams } from '../../packages/nutrition-engine/src/index.ts';
import type { MeasurementUnit } from '../../packages/domain/src/index.ts';
import type { MealSlot, MealTemplate } from '../types/nutrition';
import { FOODS_BY_ID } from './nutrition';

export interface SpoonCharacterRecipeInfo {
  id: number;
  title: string;
  readyInMinutes?: number;
  servings?: number;
  nutrition: {
    calories?: number;
    protein?: number;
    fat?: number;
    carbs?: number;
    fiber?: number;
  };
  extendedIngredients?: Array<{
    id: number;
    name: string;
    image?: string;
    amount: number;
    unit?: string;
    original?: string;
    localizedName?: string;
    unitAbbrev?: string;
  }>;
}

const NORMALIZE = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const UNIT_ALIAS_MAP: Record<string, MeasurementUnit> = {
  g: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  cup: 'cup',
  cups: 'cup',
  c: 'cup',
  tbsp: 'tbsp',
  tbsps: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tbs: 'tbsp',
  tsp: 'tsp',
  tsps: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  piece: 'piece',
  pieces: 'piece',
  serving: 'piece',
  servings: 'piece',
  medium: 'piece',
  large: 'piece',
  small: 'piece',
  whole: 'piece',
  clove: 'piece',
  cloves: 'piece',
  slice: 'piece',
  slices: 'piece',
};

export function normalizeSpoonacularUnit(rawUnit: string | undefined): MeasurementUnit {
  const key = NORMALIZE(rawUnit ?? '');
  return UNIT_ALIAS_MAP[key] ?? 'g';
}

function matchFoodId(ingName: string): string | undefined {
  const key = NORMALIZE(ingName);
  if (!key) return undefined;
  const ingTokens = key.split(' ').filter((w) => w.length >= 3);
  if (ingTokens.length === 0) return undefined;
  let best: { id: string; score: number } | null = null;
  for (const food of Object.values(FOODS_BY_ID)) {
    const foodSet = new Set(NORMALIZE(food.name).split(' ').filter((w) => w.length >= 3));
    const score = ingTokens.filter((w) => foodSet.has(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { id: food.id, score };
  }
  return best?.id;
}

/**
 * Convert a Spoonacular recipe into a MealTemplate for HydraPrep's meal planner:
 * matches ingredients to the regional foods catalog and converts imperial/culinary
 * units (`oz`, `lb`, `cup`, `tbsp`, `tsp`, `piece`) cleanly to grams.
 */
export function recipeToMeal(info: SpoonCharacterRecipeInfo, slot: MealSlot): MealTemplate | null {
  const id = String(info?.id ?? '').trim();
  const title = (info?.title ?? '').trim();
  if (!id || !title) return null;

  const servings = Math.max(1, Number(info.servings) || 1);

  const ingredients = (info.extendedIngredients ?? [])
    .map((ing) => {
      const foodId = matchFoodId(ing.name ?? '');
      const amount = Number(ing.amount ?? 0);
      if (!foodId || amount <= 0) return null;
      const unit = normalizeSpoonacularUnit(ing.unit);
      const totalGrams = convertToGrams(amount, unit);
      const perServingGrams = Math.max(1, Math.round(totalGrams / servings));
      return {
        foodId,
        grams: unit === 'g' && amount >= 20 ? Math.round(amount) : perServingGrams,
        prepNote: ing.unit ? `${amount} ${ing.unit}` : undefined,
      };
    })
    .filter((x): x is { foodId: string; grams: number; prepNote: string | undefined } => Boolean(x));

  if (ingredients.length === 0) return null;

  return {
    id: `spoon_recipe_${info.id}`,
    difficulty: 'Easy',
    name: title,
    slot,
    focusTag: 'Nitric Oxide & Vascular Flow',
    prepTimeMinutes: info.readyInMinutes ?? 15,
    batchFriendly: true,
    ingredients,
    prepSteps: [`Cook "${title}" using whole foods listed as ingredients.`],
    hormonalBenefit: `Spoonacular-verified recipe, ${servings} serving(s), ${info.nutrition?.calories ?? 0} kcal.`,
  };
}
