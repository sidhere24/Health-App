import type {
  AllergenId,
  DayMealSelection,
  DietPreference,
  MacroTargets,
  MealSlot,
  MealTemplate,
  UserProfile,
  WholeFood,
} from '../types/nutrition';
import { getFoodAllergens, isFoodCompatibleWithDiet } from './nutrition';

export type TrackedNutrientKey =
  | 'zincMg'
  | 'magnesiumMg'
  | 'seleniumMcg'
  | 'nitratesMg'
  | 'proteinG'
  | 'fatG';

export interface NutrientContributor {
  foodId: string;
  foodName: string;
  amount: number;
  unit: string;
  sharePct: number;
}

export interface NutrientFoodSuggestion {
  foodId: string;
  foodName: string;
  localName: string;
  suggestedGrams: number;
  contributionAmount: number;
  unit: string;
}

export interface NutrientGapRecommendation {
  key: TrackedNutrientKey;
  label: string;
  planned: number;
  target: number;
  shortfall: number;
  unit: string;
  suggestions: NutrientFoodSuggestion[];
}

export interface DailyNutritionIntelligence {
  topContributors: Record<TrackedNutrientKey, NutrientContributor[]>;
  gaps: NutrientGapRecommendation[];
}

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];

const NUTRIENT_META: Record<
  TrackedNutrientKey,
  { label: string; unit: string; roundDecimals: number }
> = {
  zincMg: { label: 'Zinc', unit: 'mg', roundDecimals: 1 },
  magnesiumMg: { label: 'Magnesium', unit: 'mg', roundDecimals: 0 },
  seleniumMcg: { label: 'Selenium', unit: 'mcg', roundDecimals: 1 },
  nitratesMg: { label: 'Dietary Nitrates', unit: 'mg', roundDecimals: 0 },
  proteinG: { label: 'Protein', unit: 'g', roundDecimals: 1 },
  fatG: { label: 'Healthy Fats', unit: 'g', roundDecimals: 1 },
};

function roundVal(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function isFoodSafeForProfile(
  food: WholeFood,
  diet: DietPreference,
  excludedAllergens: AllergenId[]
): boolean {
  if (!isFoodCompatibleWithDiet(food.id, diet, food)) return false;
  if (excludedAllergens.length === 0) return true;
  const allergens = getFoodAllergens(food.id, food);
  return !allergens.some((a) => excludedAllergens.includes(a));
}

function pickGapSuggestions(
  key: TrackedNutrientKey,
  shortfall: number,
  diet: DietPreference,
  excludedAllergens: AllergenId[],
  foodsById: Record<string, WholeFood>
): NutrientFoodSuggestion[] {
  const meta = NUTRIENT_META[key];
  const candidates = Object.values(foodsById)
    .filter((food) => food.per100g[key] > 0 && isFoodSafeForProfile(food, diet, excludedAllergens))
    .sort((a, b) => b.per100g[key] - a.per100g[key])
    .slice(0, 3);

  return candidates.map((food) => {
    const per100 = food.per100g[key];
    const rawGrams = (shortfall / per100) * 100;
    const clampedGrams = Math.max(15, Math.min(180, Math.round(rawGrams / 5) * 5));
    const contribution = roundVal((per100 * clampedGrams) / 100, meta.roundDecimals);

    return {
      foodId: food.id,
      foodName: food.name,
      localName: food.localName,
      suggestedGrams: clampedGrams,
      contributionAmount: contribution,
      unit: meta.unit,
    };
  });
}

/**
 * Pure, deterministic nutrition intelligence engine (independent of AI):
 * - Computes top contributing whole foods for every tracked mineral and macro.
 * - Detects shortfalls (< 95% of target) and recommends diet- and allergen-safe
 *   local whole foods with practical gram portions to close the gap.
 */
export function analyzeDailyNutritionIntelligence(
  daySelection: DayMealSelection,
  dayMults: Record<MealSlot, number>,
  targets: MacroTargets,
  profile: Pick<UserProfile, 'weightKg' | 'diet' | 'excludedAllergens'>,
  foodsById: Record<string, WholeFood>,
  mealsById: Record<string, MealTemplate>
): DailyNutritionIntelligence {
  const totalsByFood: Record<TrackedNutrientKey, Map<string, number>> = {
    zincMg: new Map(),
    magnesiumMg: new Map(),
    seleniumMcg: new Map(),
    nitratesMg: new Map(),
    proteinG: new Map(),
    fatG: new Map(),
  };

  const dayTotals: Record<TrackedNutrientKey, number> = {
    zincMg: 0,
    magnesiumMg: 0,
    seleniumMcg: 0,
    nitratesMg: 0,
    proteinG: 0,
    fatG: 0,
  };

  for (const slot of SLOTS) {
    const meal = mealsById[daySelection[slot]];
    if (!meal) continue;
    const mult = dayMults[slot] ?? 1;

    for (const ing of meal.ingredients) {
      const food = foodsById[ing.foodId];
      if (!food) continue;
      const factor = (ing.grams * mult) / 100;

      (Object.keys(NUTRIENT_META) as TrackedNutrientKey[]).forEach((key) => {
        const contribution = food.per100g[key] * factor;
        if (contribution > 0) {
          dayTotals[key] += contribution;
          totalsByFood[key].set(food.id, (totalsByFood[key].get(food.id) ?? 0) + contribution);
        }
      });
    }
  }

  const topContributors = {} as Record<TrackedNutrientKey, NutrientContributor[]>;
  (Object.keys(NUTRIENT_META) as TrackedNutrientKey[]).forEach((key) => {
    const meta = NUTRIENT_META[key];
    const total = dayTotals[key];
    const ranked = Array.from(totalsByFood[key].entries())
      .map(([foodId, amount]) => ({
        foodId,
        foodName: foodsById[foodId]?.name ?? foodId,
        amount: roundVal(amount, meta.roundDecimals),
        unit: meta.unit,
        sharePct: total > 0 ? Math.round((amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);
    topContributors[key] = ranked;
  });

  const targetByKey: Record<TrackedNutrientKey, number> = {
    zincMg: targets.zincMg,
    magnesiumMg: targets.magnesiumMg,
    seleniumMcg: targets.seleniumMcg,
    nitratesMg: targets.nitratesMg,
    proteinG: targets.proteinG,
    fatG: Math.round(profile.weightKg * 0.9),
  };

  const diet: DietPreference = profile.diet ?? 'non-veg';
  const excludedAllergens: AllergenId[] = profile.excludedAllergens ?? [];
  const gaps: NutrientGapRecommendation[] = [];

  (Object.keys(NUTRIENT_META) as TrackedNutrientKey[]).forEach((key) => {
    const target = targetByKey[key];
    const planned = dayTotals[key];
    if (target <= 0 || planned >= target * 0.95) return;

    const meta = NUTRIENT_META[key];
    const shortfall = roundVal(target - planned, meta.roundDecimals);
    if (shortfall <= 0) return;

    const suggestions = pickGapSuggestions(key, shortfall, diet, excludedAllergens, foodsById);
    if (suggestions.length > 0) {
      gaps.push({
        key,
        label: meta.label,
        planned: roundVal(planned, meta.roundDecimals),
        target,
        shortfall,
        unit: meta.unit,
        suggestions,
      });
    }
  });

  return { topContributors, gaps };
}

export interface BackupValidationResult {
  ok: true;
  data: Record<string, unknown>;
}

export interface BackupValidationError {
  ok: false;
  error: string;
}

/**
 * Validate a user-imported HydraPrep JSON backup before restoring into localStorage.
 */
export function validateHydraPrepBackup(
  rawJson: string
): BackupValidationResult | BackupValidationError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup file must contain a HydraPrep JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const payload =
    obj.app === 'HydraPrep' && obj.state && typeof obj.state === 'object'
      ? (obj.state as Record<string, unknown>)
      : obj;

  if (!payload.profile || typeof payload.profile !== 'object') {
    return { ok: false, error: 'Backup is missing a valid user profile.' };
  }
  if (!payload.weekPlan || typeof payload.weekPlan !== 'object') {
    return { ok: false, error: 'Backup is missing a valid weekly meal plan.' };
  }

  const prof = payload.profile as Record<string, unknown>;
  if (typeof prof.age !== 'number' || typeof prof.weightKg !== 'number') {
    return { ok: false, error: 'Backup profile has invalid biometric values.' };
  }

  return { ok: true, data: payload };
}
