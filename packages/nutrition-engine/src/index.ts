import type {
  BiologicalSex,
  FoodProvenance,
  MeasurementUnit,
  NutrientVector,
  ProfileInput,
  RdiStandard,
} from '@hydraprep/domain';
import { COUNTRY_MARKET_CONFIGS } from '@hydraprep/domain';

const UNIT_TO_GRAMS: Record<Exclude<MeasurementUnit, 'piece'>, number> = {
  g: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
  ml: 1,
  l: 1000,
  cup: 240,
  tbsp: 15,
  tsp: 5,
};

/**
 * Deterministic unit converter to grams. For discrete items (`piece`), uses the
 * food's calibrated `gramsPerPiece` (defaulting to 50g, e.g. 1 medium whole egg).
 */
export function convertToGrams(
  quantity: number,
  unit: MeasurementUnit,
  gramsPerPiece = 50
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  if (unit === 'piece') {
    return Math.round(quantity * Math.max(1, gramsPerPiece) * 10) / 10;
  }
  return Math.round(quantity * UNIT_TO_GRAMS[unit] * 10) / 10;
}

export interface CountryRdiTargets {
  standard: RdiStandard;
  zincMg: number;
  magnesiumMg: number;
  seleniumMcg: number;
  ironMg: number;
  calciumMg: number;
  potassiumMg: number;
  sodiumMgMax: number;
  omega3G: number;
  vitAMcg: number;
  vitB12Mcg: number;
  vitCMg: number;
  vitDMcg: number;
  nitratesMg: number;
}

export function getCountryRdiTargets(
  standard: RdiStandard,
  sex: BiologicalSex,
  age: number
): CountryRdiTargets {
  const isFemale = sex === 'female';
  const isOlder = age >= 50;

  if (standard === 'ICMR_NIN') {
    // ICMR-NIN Nutrient Requirements for Indians (2020/2024 reference)
    return {
      standard,
      zincMg: isFemale ? 13.2 : 17,
      magnesiumMg: isFemale ? 370 : 440,
      seleniumMcg: 40,
      ironMg: isFemale ? (isOlder ? 19 : 29) : 19,
      calciumMg: isOlder ? 1200 : 1000,
      potassiumMg: 3500,
      sodiumMgMax: 2000,
      omega3G: isFemale ? 1.1 : 1.6,
      vitAMcg: isFemale ? 840 : 1000,
      vitB12Mcg: 2.2,
      vitCMg: isFemale ? 65 : 80,
      vitDMcg: 15,
      nitratesMg: age >= 45 ? 360 : 320,
    };
  }

  if (standard === 'UK_SACN') {
    // UK NHS / SACN Reference Nutrient Intakes
    return {
      standard,
      zincMg: isFemale ? 7 : 9.5,
      magnesiumMg: isFemale ? 270 : 300,
      seleniumMcg: isFemale ? 60 : 75,
      ironMg: isFemale ? (isOlder ? 8.7 : 14.8) : 8.7,
      calciumMg: 700,
      potassiumMg: 3500,
      sodiumMgMax: 2400,
      omega3G: isFemale ? 1.1 : 1.6,
      vitAMcg: isFemale ? 600 : 700,
      vitB12Mcg: 1.5,
      vitCMg: 40,
      vitDMcg: 10,
      nitratesMg: age >= 45 ? 360 : 320,
    };
  }

  // USDA / NIH Dietary Reference Intakes (USA)
  return {
    standard: 'USDA_NIH',
    zincMg: isFemale ? 8 : 11,
    magnesiumMg: isFemale ? (age >= 31 ? 320 : 310) : age >= 31 ? 420 : 400,
    seleniumMcg: 55,
    ironMg: isFemale ? (isOlder ? 8 : 18) : 8,
    calciumMg: isOlder && isFemale ? 1200 : 1000,
    potassiumMg: isFemale ? 2600 : 3400,
    sodiumMgMax: 2300,
    omega3G: isFemale ? 1.1 : 1.6,
    vitAMcg: isFemale ? 700 : 900,
    vitB12Mcg: 2.4,
    vitCMg: isFemale ? 75 : 90,
    vitDMcg: age > 70 ? 20 : 15,
    nitratesMg: age >= 45 ? 360 : 320,
  };
}

export interface DeterministicNutritionTargets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  hydrationMl: number;
  micros: CountryRdiTargets;
}

export function computeDeterministicTargets(
  profile: Pick<
    ProfileInput,
    'sex' | 'age' | 'weightKg' | 'heightCm' | 'activityLevel' | 'goalMode' | 'countryCode'
  >
): DeterministicNutritionTargets {
  const country = COUNTRY_MARKET_CONFIGS[profile.countryCode] ?? COUNTRY_MARKET_CONFIGS.IN;
  const sexOffset = profile.sex === 'female' ? -161 : profile.sex === 'neutral' ? -78 : 5;
  const bmr = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age + sexOffset;
  const activityMult =
    profile.activityLevel === 'athlete' ? 1.75 : profile.activityLevel === 'active' ? 1.6 : 1.45;
  const maintenance = bmr * activityMult;
  const goalDelta =
    profile.goalMode === 'fat-loss' ? -420 : profile.goalMode === 'lean-gain' ? 250 : -150;
  const minCalories = profile.sex === 'female' ? 1300 : 1500;
  const calories = Math.max(minCalories, Math.round((maintenance + goalDelta) / 10) * 10);

  const baseProteinMult =
    profile.sex === 'female'
      ? profile.goalMode === 'fat-loss'
        ? 1.9
        : 1.75
      : profile.goalMode === 'fat-loss'
        ? 2.1
        : 1.95;
  const ageProteinBonus = profile.age >= 60 ? 0.2 : profile.age >= 46 ? 0.15 : profile.age >= 36 ? 0.08 : 0;
  const proteinG = Math.round(profile.weightKg * (baseProteinMult + ageProteinBonus));

  const fatMult = profile.goalMode === 'fat-loss' ? 0.95 : 1.05;
  const fatG = Math.round(profile.weightKg * fatMult);
  const remainingCal = Math.max(360, calories - proteinG * 4 - fatG * 9);
  const carbsG = Math.round(remainingCal / 4);
  const fiberG = Math.max(25, Math.round(calories / 80));

  const baseWaterMl = Math.max(1500, profile.weightKg * 35);
  const activityWaterBonus =
    profile.activityLevel === 'athlete' ? 750 : profile.activityLevel === 'active' ? 400 : 150;
  const hydrationMl = Math.max(1500, Math.min(4000, Math.round((baseWaterMl + activityWaterBonus) / 50) * 50));

  return {
    calories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    hydrationMl,
    micros: getCountryRdiTargets(country.rdiStandard, profile.sex, profile.age),
  };
}

export interface EngineFoodItem {
  id: string;
  provenance: FoodProvenance;
  nutrientsPer100g: NutrientVector;
  pricePer100g: number;
  gramsPerPiece?: number;
}

export interface EngineIngredient {
  foodId: string;
  quantity: number;
  unit: MeasurementUnit;
}

export interface ComputedNutritionResult {
  nutrients: NutrientVector;
  totalCost: number;
  verifiedCaloriesPct: number;
  estimatedCaloriesPct: number;
}

const VERIFIED_SOURCES = new Set<FoodProvenance>([
  'verified_ifct',
  'verified_usda',
  'verified_uk_cofid',
  'spoonacular',
]);

export function emptyNutrientVector(): NutrientVector {
  return {
    calories: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: 0,
    zincMg: 0,
    magnesiumMg: 0,
    seleniumMcg: 0,
    nitratesMg: 0,
    ironMg: 0,
    calciumMg: 0,
    potassiumMg: 0,
    sodiumMg: 0,
    omega3G: 0,
    vitAMcg: 0,
    vitB12Mcg: 0,
    vitCMg: 0,
    vitDMcg: 0,
  };
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Deterministic nutrition aggregator with explicit verified-vs-estimated provenance tracking.
 */
export function computeRecipeNutrients(
  ingredients: EngineIngredient[],
  foodsById: Record<string, EngineFoodItem>,
  portionMultiplier = 1
): ComputedNutritionResult {
  const sum = emptyNutrientVector();
  let totalCost = 0;
  let verifiedCalories = 0;
  let totalCalories = 0;

  for (const ing of ingredients) {
    const food = foodsById[ing.foodId];
    if (!food) continue;
    const grams = convertToGrams(ing.quantity, ing.unit, food.gramsPerPiece) * portionMultiplier;
    if (grams <= 0) continue;
    const factor = grams / 100;
    const p = food.nutrientsPer100g;

    const itemCalories = p.calories * factor;
    totalCalories += itemCalories;
    if (VERIFIED_SOURCES.has(food.provenance)) {
      verifiedCalories += itemCalories;
    }

    sum.calories += itemCalories;
    sum.proteinG += p.proteinG * factor;
    sum.carbsG += p.carbsG * factor;
    sum.fatG += p.fatG * factor;
    sum.fiberG += p.fiberG * factor;
    sum.zincMg += p.zincMg * factor;
    sum.magnesiumMg += p.magnesiumMg * factor;
    sum.seleniumMcg += p.seleniumMcg * factor;
    sum.nitratesMg += p.nitratesMg * factor;
    sum.ironMg += (p.ironMg ?? 0) * factor;
    sum.calciumMg += (p.calciumMg ?? 0) * factor;
    sum.potassiumMg += (p.potassiumMg ?? 0) * factor;
    sum.sodiumMg += (p.sodiumMg ?? 0) * factor;
    sum.omega3G += (p.omega3G ?? 0) * factor;
    sum.vitAMcg += (p.vitAMcg ?? 0) * factor;
    sum.vitB12Mcg += (p.vitB12Mcg ?? 0) * factor;
    sum.vitCMg += (p.vitCMg ?? 0) * factor;
    sum.vitDMcg += (p.vitDMcg ?? 0) * factor;
    totalCost += food.pricePer100g * factor;
  }

  const verifiedCaloriesPct =
    totalCalories > 0 ? Math.round((verifiedCalories / totalCalories) * 100) : 100;

  return {
    nutrients: {
      calories: Math.round(sum.calories),
      proteinG: round1(sum.proteinG),
      carbsG: round1(sum.carbsG),
      fatG: round1(sum.fatG),
      fiberG: round1(sum.fiberG),
      zincMg: round1(sum.zincMg),
      magnesiumMg: Math.round(sum.magnesiumMg),
      seleniumMcg: round1(sum.seleniumMcg),
      nitratesMg: Math.round(sum.nitratesMg),
      ironMg: round1(sum.ironMg),
      calciumMg: Math.round(sum.calciumMg),
      potassiumMg: Math.round(sum.potassiumMg),
      sodiumMg: Math.round(sum.sodiumMg),
      omega3G: round1(sum.omega3G),
      vitAMcg: Math.round(sum.vitAMcg),
      vitB12Mcg: round1(sum.vitB12Mcg),
      vitCMg: round1(sum.vitCMg),
      vitDMcg: round1(sum.vitDMcg),
    },
    totalCost: Math.round(totalCost * 100) / 100,
    verifiedCaloriesPct,
    estimatedCaloriesPct: Math.max(0, 100 - verifiedCaloriesPct),
  };
}
