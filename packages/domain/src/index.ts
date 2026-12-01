import { z } from 'zod';

export const CountryCodeSchema = z.enum(['IN', 'US', 'GB']);
export type CountryCode = z.infer<typeof CountryCodeSchema>;

export const UnitSystemSchema = z.enum(['metric', 'imperial']);
export type UnitSystem = z.infer<typeof UnitSystemSchema>;

export const RdiStandardSchema = z.enum(['ICMR_NIN', 'USDA_NIH', 'UK_SACN']);
export type RdiStandard = z.infer<typeof RdiStandardSchema>;

export const BiologicalSexSchema = z.enum(['female', 'male', 'neutral']);
export type BiologicalSex = z.infer<typeof BiologicalSexSchema>;

export const GoalModeSchema = z.enum(['recomp', 'fat-loss', 'lean-gain']);
export type GoalMode = z.infer<typeof GoalModeSchema>;

export const ActivityLevelSchema = z.enum(['moderate', 'active', 'athlete']);
export type ActivityLevel = z.infer<typeof ActivityLevelSchema>;

export const DietTypeSchema = z.enum(['non-veg', 'eggetarian', 'vegetarian', 'vegan']);
export type DietType = z.infer<typeof DietTypeSchema>;

export const AllergenIdSchema = z.enum(['dairy', 'eggs', 'nuts', 'fish', 'soy', 'gluten', 'shellfish']);
export type AllergenId = z.infer<typeof AllergenIdSchema>;

export const FoodCategorySchema = z.enum([
  'produce',
  'grains_seeds',
  'protein',
  'dairy_eggs',
  'pantry',
]);
export type FoodCategory = z.infer<typeof FoodCategorySchema>;

export const FoodProvenanceSchema = z.enum([
  'verified_ifct',
  'verified_usda',
  'verified_uk_cofid',
  'spoonacular',
  'user_custom',
  'ai_estimated',
]);
export type FoodProvenance = z.infer<typeof FoodProvenanceSchema>;

export const MeasurementUnitSchema = z.enum([
  'g',
  'kg',
  'oz',
  'lb',
  'ml',
  'l',
  'cup',
  'tbsp',
  'tsp',
  'piece',
]);
export type MeasurementUnit = z.infer<typeof MeasurementUnitSchema>;

export const HealthModuleIdSchema = z.enum([
  'general_nutrition',
  'hormonal_vitality',
  'cycle_mineral_balance',
  'metabolic_stability',
  'athletic_recovery',
]);
export type HealthModuleId = z.infer<typeof HealthModuleIdSchema>;

export const SubscriptionTierSchema = z.enum(['free', 'premium', 'pro', 'family']);
export type SubscriptionTier = z.infer<typeof SubscriptionTierSchema>;

export const SubscriptionProviderSchema = z.enum(['stripe', 'apple', 'google', 'manual']);
export type SubscriptionProvider = z.infer<typeof SubscriptionProviderSchema>;

export interface CountryMarketConfig {
  countryCode: CountryCode;
  name: string;
  currencyCode: string;
  currencySymbol: string;
  unitSystem: UnitSystem;
  rdiStandard: RdiStandard;
  defaultTimezone: string;
  defaultDailyBudget: number;
  categoryLabels: Record<FoodCategory, string>;
}

export const COUNTRY_MARKET_CONFIGS: Record<CountryCode, CountryMarketConfig> = {
  IN: {
    countryCode: 'IN',
    name: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    unitSystem: 'metric',
    rdiStandard: 'ICMR_NIN',
    defaultTimezone: 'Asia/Kolkata',
    defaultDailyBudget: 260,
    categoryLabels: {
      produce: 'Fresh Produce & Greens',
      grains_seeds: 'Whole Grains, Pulses & Seeds',
      protein: 'Poultry, Fish & Meat',
      dairy_eggs: 'Dairy & Farm Eggs',
      pantry: 'Cold-Pressed Oils & Pantry',
    },
  },
  US: {
    countryCode: 'US',
    name: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    unitSystem: 'imperial',
    rdiStandard: 'USDA_NIH',
    defaultTimezone: 'America/New_York',
    defaultDailyBudget: 16,
    categoryLabels: {
      produce: 'Produce & Leafy Greens',
      grains_seeds: 'Whole Grains, Legumes & Seeds',
      protein: 'Butcher, Poultry & Seafood',
      dairy_eggs: 'Dairy, Yogurt & Eggs',
      pantry: 'Oils, Nuts & Pantry Staples',
    },
  },
  GB: {
    countryCode: 'GB',
    name: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    unitSystem: 'imperial',
    rdiStandard: 'UK_SACN',
    defaultTimezone: 'Europe/London',
    defaultDailyBudget: 12,
    categoryLabels: {
      produce: 'Fresh Produce & Veg',
      grains_seeds: 'Grains, Pulses & Seeds',
      protein: 'Butcher & Fishmonger',
      dairy_eggs: 'Dairy, Kefir & Eggs',
      pantry: 'Storecupboard & Oils',
    },
  },
};

export function mapLegacyLocationToCountry(locationId: string): CountryCode {
  if (locationId === 'usa') return 'US';
  if (locationId === 'uk') return 'GB';
  return 'IN';
}

export function mapLegacyMarketChannelToCategory(channel: string): FoodCategory {
  if (channel.includes('Seeds & Grains')) return 'grains_seeds';
  if (channel.includes('Poultry, Fish')) return 'protein';
  if (channel.includes('Dairy & Eggs')) return 'dairy_eggs';
  if (channel.includes('Produce')) return 'produce';
  return 'pantry';
}

export const NutrientVectorSchema = z.object({
  calories: z.number().min(0),
  proteinG: z.number().min(0),
  carbsG: z.number().min(0),
  fatG: z.number().min(0),
  fiberG: z.number().min(0),
  zincMg: z.number().min(0),
  magnesiumMg: z.number().min(0),
  seleniumMcg: z.number().min(0),
  nitratesMg: z.number().min(0),
  ironMg: z.number().min(0).default(0),
  calciumMg: z.number().min(0).default(0),
  potassiumMg: z.number().min(0).default(0),
  sodiumMg: z.number().min(0).default(0),
  omega3G: z.number().min(0).default(0),
  vitAMcg: z.number().min(0).default(0),
  vitB12Mcg: z.number().min(0).default(0),
  vitCMg: z.number().min(0).default(0),
  vitDMcg: z.number().min(0).default(0),
});
export type NutrientVector = z.infer<typeof NutrientVectorSchema>;

export const ProfileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  sex: BiologicalSexSchema.default('neutral'),
  age: z.number().int().min(18).max(100),
  weightKg: z.number().min(35).max(250),
  heightCm: z.number().min(120).max(240),
  activityLevel: ActivityLevelSchema,
  goalMode: GoalModeSchema,
  dietType: DietTypeSchema.default('non-veg'),
  excludedAllergens: z.array(AllergenIdSchema).default([]),
  householdServings: z.number().int().min(1).max(12).default(1),
  countryCode: CountryCodeSchema.default('IN'),
  timezone: z.string().min(1).max(64).default('Asia/Kolkata'),
  currencyCode: z.string().length(3).default('INR'),
  unitSystem: UnitSystemSchema.default('metric'),
  dailyBudgetAmount: z.number().min(0).max(100000),
  activeHealthModules: z.array(HealthModuleIdSchema).default(['general_nutrition']),
});
export type ProfileInput = z.infer<typeof ProfileInputSchema>;

export const FoodLogInputSchema = z.object({
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(['breakfast', 'lunch', 'snack', 'dinner']),
  recipeId: z.string().min(1).optional(),
  portionMultiplier: z.number().min(0.25).max(6).default(1),
  inputMethod: z.enum(['tap', 'voice', 'photo', 'manual']).default('tap'),
  confidenceScore: z.number().min(0).max(1).optional(),
  confirmedByUser: z.boolean().default(true),
});
export type FoodLogInput = z.infer<typeof FoodLogInputSchema>;

export const ConsentUpdateSchema = z.object({
  consentType: z.enum([
    'ai_nutrition_processing',
    'ai_lab_processing',
    'product_analytics',
    'terms_privacy_v1',
  ]),
  granted: z.boolean(),
  policyVersion: z.string().min(1).max(32),
});
export type ConsentUpdate = z.infer<typeof ConsentUpdateSchema>;

export interface TierEntitlements {
  aiPlansPerMonth: number;
  aiPhotoLogsPerDay: number;
  aiVoiceLogsPerDay: number;
  labAnalysesPerMonth: number;
  analyticsHistoryDays: number;
  maxHouseholdProfiles: number;
  fullMicronutrientAnalytics: boolean;
  dataExportEnabled: boolean;
}

export const ENTITLEMENT_MATRIX: Record<SubscriptionTier, TierEntitlements> = {
  free: {
    aiPlansPerMonth: 1,
    aiPhotoLogsPerDay: 1,
    aiVoiceLogsPerDay: 2,
    labAnalysesPerMonth: 0,
    analyticsHistoryDays: 14,
    maxHouseholdProfiles: 1,
    fullMicronutrientAnalytics: false,
    dataExportEnabled: true, // Always allow user data portability (DPDP/GDPR)
  },
  premium: {
    aiPlansPerMonth: 8,
    aiPhotoLogsPerDay: 15,
    aiVoiceLogsPerDay: 15,
    labAnalysesPerMonth: 2,
    analyticsHistoryDays: 90,
    maxHouseholdProfiles: 1,
    fullMicronutrientAnalytics: true,
    dataExportEnabled: true,
  },
  pro: {
    aiPlansPerMonth: 60,
    aiPhotoLogsPerDay: 50,
    aiVoiceLogsPerDay: 50,
    labAnalysesPerMonth: 10,
    analyticsHistoryDays: 3650,
    maxHouseholdProfiles: 1,
    fullMicronutrientAnalytics: true,
    dataExportEnabled: true,
  },
  family: {
    aiPlansPerMonth: 100,
    aiPhotoLogsPerDay: 50,
    aiVoiceLogsPerDay: 50,
    labAnalysesPerMonth: 25,
    analyticsHistoryDays: 3650,
    maxHouseholdProfiles: 5,
    fullMicronutrientAnalytics: true,
    dataExportEnabled: true,
  },
};
