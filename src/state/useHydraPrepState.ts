import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HealthModuleId } from '../../packages/domain/src/index';
import { BATCH_PREP_TASKS, DEFAULT_PROFILE, DEFAULT_WEEK_PLAN, MEAL_LIBRARY } from '../data/hyderabadMeals';
import { REGIONAL_FOODS } from '../data/regionalFoods';
import { REGIONS } from '../data/regions';
import type {
  ActivityLevel,
  AffiliateLinkConfig,
  AiLocalMealPlan,
  AllergenId,
  BiologicalSex,
  ConsumedState,
  DayOfWeek,
  DietPreference,
  GoalMode,
  HydrationState,
  LabAiInsightReport,
  LabHistoryEntry,
  LocationId,
  MealDifficulty,
  MealSlot,
  MealTemplate,
  NextWeekStrategy,
  PortionMultipliers,
  TextSizeMode,
  UserProfile,
  WeeklyArchiveEntry,
  WeekPlan,
  WholeFood,
} from '../types/nutrition';
import { materializeAiPlanToAppState } from '../utils/aiMealPlan';
import { computeConsistencyMetrics } from '../utils/habits';
import { buildIngredientPurchaseLink } from '../utils/links';
import { generateNextWeekPlan } from '../utils/nextWeek';
import {
  aggregateWeeklyGrocery,
  ALLERGEN_OPTIONS,
  buildWeekPlanForAllergens,
  buildWeekPlanForDiet,
  buildWeekPlanForDifficulty,
  calculateBiometricTargets,
  calculateHydrationTargetGlasses,
  createInitialConsumedState,
  createInitialHydrationState,
  createInitialPortionMultipliers,
  getCurrentDayOfWeek,
  getLocalizedFoods,
  getLocalizedFoodsById,
  getMealsByLocation,
  MEALS_BY_ID,
  scalePortionsToTarget,
} from '../utils/nutrition';
import { validateHydraPrepBackup } from '../utils/nutritionIntelligence';
import { getShareFromUrl } from '../utils/sharing';

export const STORAGE_KEY = 'hydraprep_state_v1';

export interface PersistedState {
  profile: UserProfile;
  weekPlan: WeekPlan;
  nextWeekPlan: WeekPlan;
  multipliers: PortionMultipliers;
  consumed: ConsumedState;
  hydration: HydrationState;
  batchDone: Record<string, boolean>;
  nextWeekPrepDone: Record<string, boolean>;
  pantryChecked: Record<string, boolean>;
  selectedDay: DayOfWeek;
  customFoods: WholeFood[];
  customMeals: MealTemplate[];
  affiliateConfig: AffiliateLinkConfig;
  onboardingComplete: boolean;
  weekHistory: WeeklyArchiveEntry[];
  aiLocalPlan: AiLocalMealPlan | null;
  isAiPlanActive: boolean;
  labReport: LabAiInsightReport | null;
  labHistory: LabHistoryEntry[];
  aiConsentGranted: boolean;
  textSize: TextSizeMode;
  activeHealthModules: HealthModuleId[];
}

export interface ToastNotification {
  id: number;
  message: string;
  undo?: () => void;
}

const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snack: 'Snack',
  dinner: 'Dinner',
};

const DEFAULT_AMAZON_PARTNER_TAG = 'sid036-21';

const DEFAULT_AFFILIATE_CONFIG: AffiliateLinkConfig = {
  storePlatform: 'amazon_in',
  affiliateTag: DEFAULT_AMAZON_PARTNER_TAG,
  customUrls: {},
};

const VALID_MODULES: Set<HealthModuleId> = new Set([
  'general_nutrition',
  'hormonal_vitality',
  'cycle_mineral_balance',
  'metabolic_stability',
  'athletic_recovery',
]);

export function loadInitialState(): PersistedState {
  const defaultNextWeek = generateNextWeekPlan(
    DEFAULT_WEEK_PLAN,
    DEFAULT_PROFILE.diet ?? 'non-veg',
    DEFAULT_PROFILE.excludedAllergens ?? [],
    MEAL_LIBRARY,
    undefined,
    'rotate'
  );

  const defaults: PersistedState = {
    profile: {
      ...DEFAULT_PROFILE,
      householdServings: DEFAULT_PROFILE.householdServings ?? 1,
      excludedAllergens: DEFAULT_PROFILE.excludedAllergens ?? [],
    },
    weekPlan: DEFAULT_WEEK_PLAN,
    nextWeekPlan: defaultNextWeek,
    multipliers: createInitialPortionMultipliers(),
    consumed: createInitialConsumedState(),
    hydration: createInitialHydrationState(),
    batchDone: {},
    nextWeekPrepDone: {},
    pantryChecked: {},
    selectedDay: getCurrentDayOfWeek(),
    customFoods: [],
    customMeals: [],
    affiliateConfig: DEFAULT_AFFILIATE_CONFIG,
    onboardingComplete: false,
    weekHistory: [],
    aiLocalPlan: null,
    isAiPlanActive: false,
    labReport: null,
    labHistory: [],
    aiConsentGranted: false,
    textSize: 'standard',
    activeHealthModules: ['general_nutrition', 'hormonal_vitality'],
  };

  if (typeof window === 'undefined') return defaults;

  try {
    const shared = getShareFromUrl();
    if (shared) {
      return {
        ...defaults,
        weekPlan: shared.weekPlan,
        multipliers: shared.multipliers,
        consumed: shared.consumed ?? defaults.consumed,
        onboardingComplete: true,
      };
    }

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const validSex: BiologicalSex =
      parsed.profile?.sex === 'female' ||
      parsed.profile?.sex === 'male' ||
      parsed.profile?.sex === 'neutral'
        ? parsed.profile.sex
        : defaults.profile.sex ?? 'male';
    const validAllergenIds = new Set<AllergenId>(ALLERGEN_OPTIONS.map((o) => o.id));
    const parsedAllergens = Array.isArray(parsed.profile?.excludedAllergens)
      ? parsed.profile.excludedAllergens.filter((id): id is AllergenId =>
          validAllergenIds.has(id as AllergenId)
        )
      : [];
    const parsedServings =
      typeof parsed.profile?.householdServings === 'number' &&
      Number.isFinite(parsed.profile.householdServings)
        ? Math.max(1, Math.min(6, Math.round(parsed.profile.householdServings)))
        : 1;
    const mergedProfile: UserProfile = {
      ...defaults.profile,
      ...(parsed.profile ?? {}),
      sex: validSex,
      diet: parsed.profile?.diet ?? 'non-veg',
      locationId:
        parsed.profile?.locationId && REGIONS[parsed.profile.locationId]
          ? parsed.profile.locationId
          : defaults.profile.locationId,
      excludedAllergens: parsedAllergens,
      householdServings: parsedServings,
    };

    const aiLocalPlan =
      parsed.aiLocalPlan &&
      typeof parsed.aiLocalPlan === 'object' &&
      Array.isArray(parsed.aiLocalPlan.localFoods) &&
      Array.isArray(parsed.aiLocalPlan.meals)
        ? parsed.aiLocalPlan
        : null;

    const parsedLabReport =
      parsed.labReport &&
      typeof parsed.labReport === 'object' &&
      typeof parsed.labReport.summary === 'string' &&
      Array.isArray(parsed.labReport.extractedMarkers)
        ? parsed.labReport
        : null;

    const mergedWeekPlan = { ...defaults.weekPlan, ...(parsed.weekPlan ?? {}) };
    const mergedNextWeekPlan = parsed.nextWeekPlan
      ? { ...defaults.nextWeekPlan, ...parsed.nextWeekPlan }
      : generateNextWeekPlan(
          mergedWeekPlan,
          mergedProfile.diet ?? 'non-veg',
          mergedProfile.excludedAllergens ?? [],
          MEAL_LIBRARY,
          undefined,
          'rotate'
        );

    const parsedModules = Array.isArray(parsed.activeHealthModules)
      ? parsed.activeHealthModules.filter((m): m is HealthModuleId => VALID_MODULES.has(m))
      : [];

    return {
      profile: mergedProfile,
      weekPlan: mergedWeekPlan,
      nextWeekPlan: mergedNextWeekPlan,
      multipliers: { ...defaults.multipliers, ...(parsed.multipliers ?? {}) },
      consumed: { ...defaults.consumed, ...(parsed.consumed ?? {}) },
      hydration: { ...defaults.hydration, ...(parsed.hydration ?? {}) },
      batchDone: parsed.batchDone ?? {},
      nextWeekPrepDone: parsed.nextWeekPrepDone ?? {},
      pantryChecked: parsed.pantryChecked ?? {},
      selectedDay: parsed.selectedDay ?? defaults.selectedDay,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      customMeals: Array.isArray(parsed.customMeals) ? parsed.customMeals : [],
      affiliateConfig: {
        storePlatform:
          parsed.affiliateConfig?.storePlatform ??
          REGIONS[mergedProfile.locationId].defaultStorePlatform,
        affiliateTag: DEFAULT_AMAZON_PARTNER_TAG,
        customUrls: parsed.affiliateConfig?.customUrls ?? {},
      },
      onboardingComplete: Boolean(parsed.onboardingComplete),
      weekHistory: Array.isArray(parsed.weekHistory) ? parsed.weekHistory : [],
      aiLocalPlan,
      isAiPlanActive: Boolean(parsed.isAiPlanActive && aiLocalPlan),
      labReport: parsedLabReport,
      labHistory: Array.isArray(parsed.labHistory) ? parsed.labHistory.slice(0, 15) : [],
      aiConsentGranted: Boolean(parsed.aiConsentGranted),
      textSize: parsed.textSize === 'large' ? 'large' : 'standard',
      activeHealthModules:
        parsedModules.length > 0 ? parsedModules : ['general_nutrition', 'hormonal_vitality'],
    };
  } catch {
    return defaults;
  }
}

export function useHydraPrepState(onSyncConsent?: (granted: boolean) => void) {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [regionalFoods, setRegionalFoods] = useState<WholeFood[]>([]);
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [skipNote, setSkipNote] = useState('');

  const showToast = useCallback((message: string, undo?: () => void) => {
    setToast({ id: Date.now(), message, undo });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.textSize = state.textSize;
    }
  }, [state.textSize]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [state]);

  useEffect(() => {
    const locationId = state.profile.locationId;
    const staticFallback = REGIONAL_FOODS[locationId] ?? [];
    if (locationId !== 'usa' && locationId !== 'uk') {
      setRegionalFoods([]);
      return;
    }
    setRegionalFoods(staticFallback);
    let cancelled = false;
    fetch(`/api/regional-foods/${locationId}`)
      .then((res) => (res.ok ? res.json() : staticFallback))
      .then((foods: unknown) => {
        if (!cancelled && Array.isArray(foods) && foods.length > 0) {
          setRegionalFoods(foods as WholeFood[]);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [state.profile.locationId]);

  const targets = useMemo(() => calculateBiometricTargets(state.profile), [state.profile]);
  const hydrationTarget = useMemo(
    () => calculateHydrationTargetGlasses(state.profile.weightKg, state.profile.activity),
    [state.profile.weightKg, state.profile.activity]
  );

  const materializedAi = useMemo(
    () => (state.aiLocalPlan ? materializeAiPlanToAppState(state.aiLocalPlan) : null),
    [state.aiLocalPlan]
  );

  const effectiveCustomFoods = useMemo(
    () =>
      state.isAiPlanActive && materializedAi
        ? [...materializedAi.foods, ...state.customFoods]
        : state.customFoods,
    [state.isAiPlanActive, materializedAi, state.customFoods]
  );

  const localizedFoods = useMemo(
    () => getLocalizedFoods(state.profile.locationId, effectiveCustomFoods, regionalFoods),
    [state.profile.locationId, effectiveCustomFoods, regionalFoods]
  );

  const localizedFoodsById = useMemo(
    () => getLocalizedFoodsById(state.profile.locationId, effectiveCustomFoods, regionalFoods),
    [state.profile.locationId, effectiveCustomFoods, regionalFoods]
  );

  const locationMeals = useMemo(
    () => getMealsByLocation(state.profile.locationId),
    [state.profile.locationId]
  );

  const activeMealLibrary = useMemo(() => {
    const base =
      locationMeals === MEAL_LIBRARY ? MEAL_LIBRARY : [...locationMeals, ...MEAL_LIBRARY];
    const extra = [
      ...(state.isAiPlanActive && materializedAi ? materializedAi.meals : []),
      ...state.customMeals,
    ];
    const seen = new Set<string>();
    const combined: MealTemplate[] = [];
    for (const meal of [...extra, ...base]) {
      if (seen.has(meal.id)) continue;
      seen.add(meal.id);
      combined.push(meal);
    }
    return combined;
  }, [locationMeals, state.isAiPlanActive, materializedAi, state.customMeals]);

  const activeMealsById = useMemo(
    () => ({
      ...MEALS_BY_ID,
      ...Object.fromEntries(locationMeals.map((m) => [m.id, m])),
      ...Object.fromEntries(state.customMeals.map((m) => [m.id, m])),
      ...(state.isAiPlanActive && materializedAi
        ? Object.fromEntries(materializedAi.meals.map((m) => [m.id, m]))
        : {}),
    }),
    [locationMeals, state.customMeals, state.isAiPlanActive, materializedAi]
  );

  const activeBatchTasks = useMemo(
    () =>
      state.isAiPlanActive && materializedAi && materializedAi.batchTasks.length > 0
        ? materializedAi.batchTasks
        : BATCH_PREP_TASKS,
    [state.isAiPlanActive, materializedAi]
  );

  const handleChangeLocation = (locationId: LocationId) => {
    const nextRegion = REGIONS[locationId] ?? REGIONS.hyderabad;
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        locationId,
        dailyBudgetInr: nextRegion.defaultDailyBudget,
      },
      affiliateConfig: {
        ...prev.affiliateConfig,
        storePlatform: nextRegion.defaultStorePlatform,
        affiliateTag: DEFAULT_AMAZON_PARTNER_TAG,
      },
    }));
  };

  const handleChangeDiet = (diet: DietPreference) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, diet },
      weekPlan:
        diet === 'non-veg' ? DEFAULT_WEEK_PLAN : buildWeekPlanForDiet(diet, prev.weekPlan),
    }));
  };

  const handleToggleHealthModule = (moduleId: HealthModuleId) => {
    setState((prev) => {
      const exists = prev.activeHealthModules.includes(moduleId);
      const next = exists
        ? prev.activeHealthModules.filter((m) => m !== moduleId)
        : [...prev.activeHealthModules, moduleId];
      return {
        ...prev,
        activeHealthModules: next.length > 0 ? next : ['general_nutrition'],
      };
    });
  };

  const handleApplyOnboarding = (next: {
    sex: BiologicalSex;
    age: number;
    weightKg: number;
    heightCm: number;
    locationId: LocationId;
    diet: DietPreference;
    goal: GoalMode;
    activity: ActivityLevel;
    dailyBudgetInr: number;
  }) => {
    const nextRegion = REGIONS[next.locationId] ?? REGIONS.hyderabad;
    const nextProfile: UserProfile = {
      ...state.profile,
      sex: next.sex,
      age: next.age,
      weightKg: next.weightKg,
      heightCm: next.heightCm,
      locationId: next.locationId,
      diet: next.diet,
      goal: next.goal,
      activity: next.activity,
      dailyBudgetInr: next.dailyBudgetInr ?? nextRegion.defaultDailyBudget,
    };
    const nextTargets = calculateBiometricTargets(nextProfile);
    const nextFoodsById = getLocalizedFoodsById(
      next.locationId,
      state.customFoods,
      REGIONAL_FOODS[next.locationId] ?? []
    );
    const nextPlan =
      next.diet === 'non-veg'
        ? DEFAULT_WEEK_PLAN
        : buildWeekPlanForDiet(next.diet, DEFAULT_WEEK_PLAN);
    const nextMults = scalePortionsToTarget(nextPlan, nextTargets, nextFoodsById);

    setState((prev) => ({
      ...prev,
      profile: nextProfile,
      weekPlan: nextPlan,
      multipliers: nextMults,
      onboardingComplete: true,
      affiliateConfig: {
        ...prev.affiliateConfig,
        storePlatform: nextRegion.defaultStorePlatform,
        affiliateTag: DEFAULT_AMAZON_PARTNER_TAG,
      },
    }));
    setSkipNote('');
    showToast(`Plan personalized for ${nextRegion.shortLabel} (${nextTargets.calories} kcal/day)`);
  };

  const handleAddMealToPlan = (meal: MealTemplate, slot: MealSlot) => {
    setState((prev) => ({
      ...prev,
      customMeals: [meal, ...prev.customMeals.filter((m) => m.id !== meal.id)],
      weekPlan: {
        ...prev.weekPlan,
        [prev.selectedDay]: {
          ...prev.weekPlan[prev.selectedDay],
          [slot]: meal.id,
        },
      },
    }));
    showToast(`Added "${meal.name}" to ${state.selectedDay} ${SLOT_LABELS[slot]}`);
  };

  const handleStartNewWeek = () => {
    const metrics = computeConsistencyMetrics(
      state.weekPlan,
      state.multipliers,
      state.consumed,
      targets,
      localizedFoodsById,
      activeMealsById
    );
    setState((prev) => ({
      ...prev,
      consumed: createInitialConsumedState(),
      hydration: createInitialHydrationState(),
      batchDone: {},
      weekHistory: [
        ...prev.weekHistory,
        {
          weekLabel: `W${prev.weekHistory.length + 1}`,
          loggedMeals: metrics.loggedMealsCount,
          totalMeals: metrics.totalMealsCount,
          adherencePct: metrics.adherencePct,
          activeDays: metrics.activeDaysCount,
        },
      ],
    }));
  };

  const handleScaleWeekToTarget = () => {
    const scaled = scalePortionsToTarget(
      state.weekPlan,
      targets,
      localizedFoodsById,
      activeMealsById
    );
    setState((prev) => ({ ...prev, multipliers: scaled }));
  };

  const handleAdaptWeekDifficulty = (maxDifficulty: MealDifficulty) => {
    const previousPlan = state.weekPlan;
    const previousMultipliers = state.multipliers;
    const diet = state.profile.diet ?? 'non-veg';
    const nextPlan = buildWeekPlanForDifficulty(
      maxDifficulty,
      state.weekPlan,
      diet,
      activeMealLibrary
    );
    const scaled = scalePortionsToTarget(
      nextPlan,
      targets,
      localizedFoodsById,
      activeMealsById
    );
    setState((prev) => ({ ...prev, weekPlan: nextPlan, multipliers: scaled }));
    showToast(
      `Adapted week to ${maxDifficulty === 'Easy' ? 'Easy' : '<= Moderate'} meals`,
      () => {
        setState((prev) => ({
          ...prev,
          weekPlan: previousPlan,
          multipliers: previousMultipliers,
        }));
        setToast(null);
      }
    );
  };

  const handleAdjustHydration = (delta: number) => {
    setState((prev) => {
      const current = prev.hydration[prev.selectedDay] ?? 0;
      const nextValue = Math.max(0, Math.min(20, current + delta));
      return {
        ...prev,
        hydration: { ...prev.hydration, [prev.selectedDay]: nextValue },
      };
    });
  };

  const handleChangeHouseholdServings = (servings: number) => {
    const clamped = Math.max(1, Math.min(6, Math.round(servings)));
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, householdServings: clamped },
    }));
    showToast(`Grocery list scaled for ${clamped} ${clamped === 1 ? 'person' : 'people'}`);
  };

  const handleAdaptWeekAllergens = () => {
    const excluded = state.profile.excludedAllergens ?? [];
    if (excluded.length === 0) return;
    const previousPlan = state.weekPlan;
    const previousMultipliers = state.multipliers;
    const diet = state.profile.diet ?? 'non-veg';
    const nextPlan = buildWeekPlanForAllergens(
      excluded,
      state.weekPlan,
      diet,
      activeMealLibrary,
      localizedFoodsById
    );
    const scaled = scalePortionsToTarget(
      nextPlan,
      targets,
      localizedFoodsById,
      activeMealsById
    );
    setState((prev) => ({ ...prev, weekPlan: nextPlan, multipliers: scaled }));
    const excludedLabels = excluded
      .map((id) => ALLERGEN_OPTIONS.find((o) => o.id === id)?.label ?? id)
      .join(', ');
    showToast(`Adapted week to exclude ${excludedLabels}`, () => {
      setState((prev) => ({
        ...prev,
        weekPlan: previousPlan,
        multipliers: previousMultipliers,
      }));
      setToast(null);
    });
  };

  const handleAiPlanGenerated = (plan: AiLocalMealPlan) => {
    setState((prev) => ({ ...prev, aiLocalPlan: plan }));
  };

  const handleApplyAiPlan = (plan: AiLocalMealPlan) => {
    const mat = materializeAiPlanToAppState(plan);
    const mergedFoodsById = getLocalizedFoodsById(state.profile.locationId, [
      ...mat.foods,
      ...state.customFoods,
    ]);
    const mergedMealsById = {
      ...MEALS_BY_ID,
      ...Object.fromEntries(mat.meals.map((m) => [m.id, m])),
    };
    const scaledMults = scalePortionsToTarget(
      mat.weekPlan,
      targets,
      mergedFoodsById,
      mergedMealsById
    );
    setState((prev) => ({
      ...prev,
      aiLocalPlan: plan,
      isAiPlanActive: true,
      weekPlan: mat.weekPlan,
      multipliers: scaledMults,
      batchDone: {},
    }));
  };

  const handleRestoreCuratedPlan = () => {
    const diet = state.profile.diet ?? 'non-veg';
    const nextPlan =
      diet === 'non-veg' ? DEFAULT_WEEK_PLAN : buildWeekPlanForDiet(diet, DEFAULT_WEEK_PLAN);
    const baseFoodsById = getLocalizedFoodsById(state.profile.locationId, state.customFoods);
    const scaledMults = scalePortionsToTarget(nextPlan, targets, baseFoodsById, MEALS_BY_ID);
    setState((prev) => ({
      ...prev,
      isAiPlanActive: false,
      weekPlan: nextPlan,
      multipliers: scaledMults,
      batchDone: {},
    }));
  };

  const handleToggleConsumed = (day: DayOfWeek, slot: MealSlot) => {
    const wasConsumed = state.consumed[day][slot];
    setState((prev) => ({
      ...prev,
      consumed: {
        ...prev.consumed,
        [day]: { ...prev.consumed[day], [slot]: !wasConsumed },
      },
    }));
    showToast(`${wasConsumed ? 'Unchecked' : 'Logged'} ${day} ${SLOT_LABELS[slot]}`, () => {
      setState((prev) => ({
        ...prev,
        consumed: {
          ...prev.consumed,
          [day]: { ...prev.consumed[day], [slot]: wasConsumed },
        },
      }));
      setToast(null);
    });
  };

  const handleMarkAllDayConsumed = (day: DayOfWeek, value: boolean) => {
    const previousDay = state.consumed[day];
    setState((prev) => ({
      ...prev,
      consumed: {
        ...prev.consumed,
        [day]: { breakfast: value, lunch: value, snack: value, dinner: value },
      },
    }));
    showToast(value ? `Logged all 4 meals for ${day}` : `Cleared meal logs for ${day}`, () => {
      setState((prev) => ({
        ...prev,
        consumed: { ...prev.consumed, [day]: previousDay },
      }));
      setToast(null);
    });
  };

  const handleChangeMultiplier = (day: DayOfWeek, slot: MealSlot, value: number) => {
    setState((prev) => ({
      ...prev,
      multipliers: {
        ...prev.multipliers,
        [day]: { ...prev.multipliers[day], [slot]: value },
      },
    }));
  };

  const handleSelectMealForSwap = (
    day: DayOfWeek,
    slot: MealSlot,
    targetWeek: 'current' | 'next',
    mealId: string
  ) => {
    if (targetWeek === 'next') {
      const previousMealId = state.nextWeekPlan[day][slot];
      setState((prev) => ({
        ...prev,
        nextWeekPlan: {
          ...prev.nextWeekPlan,
          [day]: { ...prev.nextWeekPlan[day], [slot]: mealId },
        },
      }));
      showToast(`Updated Next Week ${day} ${SLOT_LABELS[slot]} meal`, () => {
        setState((prev) => ({
          ...prev,
          nextWeekPlan: {
            ...prev.nextWeekPlan,
            [day]: { ...prev.nextWeekPlan[day], [slot]: previousMealId },
          },
        }));
        setToast(null);
      });
      return;
    }

    const previousMealId = state.weekPlan[day][slot];
    setState((prev) => ({
      ...prev,
      weekPlan: {
        ...prev.weekPlan,
        [day]: { ...prev.weekPlan[day], [slot]: mealId },
      },
    }));
    showToast(`Updated ${day} ${SLOT_LABELS[slot]} meal`, () => {
      setState((prev) => ({
        ...prev,
        weekPlan: {
          ...prev.weekPlan,
          [day]: { ...prev.weekPlan[day], [slot]: previousMealId },
        },
      }));
      setToast(null);
    });
  };

  const handleGenerateNextWeek = (strategy: NextWeekStrategy) => {
    const previousNextWeek = state.nextWeekPlan;
    const generated = generateNextWeekPlan(
      state.weekPlan,
      state.profile.diet ?? 'non-veg',
      state.profile.excludedAllergens ?? [],
      activeMealLibrary,
      localizedFoodsById,
      strategy
    );
    setState((prev) => ({ ...prev, nextWeekPlan: generated, nextWeekPrepDone: {} }));
    const label =
      strategy === 'rotate'
        ? 'Fresh variety rotation'
        : strategy === 'easy'
          ? 'Quick & easy prep'
          : 'Repeated favorites';
    showToast(`Built next week plan (${label})`, () => {
      setState((prev) => ({ ...prev, nextWeekPlan: previousNextWeek }));
      setToast(null);
    });
  };

  const handlePromoteNextWeek = () => {
    const snapshot = state;
    const metrics = computeConsistencyMetrics(
      state.weekPlan,
      state.multipliers,
      state.consumed,
      targets,
      localizedFoodsById,
      activeMealsById
    );
    const promotedPlan = state.nextWeekPlan;
    const freshNextWeek = generateNextWeekPlan(
      promotedPlan,
      state.profile.diet ?? 'non-veg',
      state.profile.excludedAllergens ?? [],
      activeMealLibrary,
      localizedFoodsById,
      'rotate'
    );
    const scaled = scalePortionsToTarget(
      promotedPlan,
      targets,
      localizedFoodsById,
      activeMealsById
    );

    setState((prev) => ({
      ...prev,
      weekPlan: promotedPlan,
      nextWeekPlan: freshNextWeek,
      multipliers: scaled,
      consumed: createInitialConsumedState(),
      hydration: createInitialHydrationState(),
      batchDone: {},
      nextWeekPrepDone: {},
      weekHistory: [
        ...prev.weekHistory,
        {
          weekLabel: `W${prev.weekHistory.length + 1}`,
          loggedMeals: metrics.loggedMealsCount,
          totalMeals: metrics.totalMealsCount,
          adherencePct: metrics.adherencePct,
          activeDays: metrics.activeDaysCount,
        },
      ],
    }));
    showToast('Next week is now your active schedule (prior week archived)', () => {
      setState(snapshot);
      setToast(null);
    });
  };

  const handleToggleNextWeekPrepTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      nextWeekPrepDone: {
        ...prev.nextWeekPrepDone,
        [taskId]: !prev.nextWeekPrepDone[taskId],
      },
    }));
  };

  const handleToggleBatchTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      batchDone: { ...prev.batchDone, [taskId]: !prev.batchDone[taskId] },
    }));
  };

  const handleTogglePantryItem = (foodId: string) => {
    setState((prev) => ({
      ...prev,
      pantryChecked: { ...prev.pantryChecked, [foodId]: !prev.pantryChecked[foodId] },
    }));
  };

  const handleClearPantryChecked = () => {
    setState((prev) => ({ ...prev, pantryChecked: {} }));
  };

  const handleAddCustomFood = (food: WholeFood, customUrl?: string) => {
    setState((prev) => ({
      ...prev,
      customFoods: [food, ...prev.customFoods],
      affiliateConfig: customUrl
        ? {
            ...prev.affiliateConfig,
            customUrls: { ...prev.affiliateConfig.customUrls, [food.id]: customUrl },
          }
        : prev.affiliateConfig,
    }));
  };

  const handleDeleteCustomFood = (foodId: string) => {
    setState((prev) => {
      const nextUrls = { ...prev.affiliateConfig.customUrls };
      delete nextUrls[foodId];
      return {
        ...prev,
        customFoods: prev.customFoods.filter((f) => f.id !== foodId),
        affiliateConfig: { ...prev.affiliateConfig, customUrls: nextUrls },
      };
    });
  };

  const handleResetDefaults = () => {
    const snapshot = state;
    const resetNextWeek = generateNextWeekPlan(
      DEFAULT_WEEK_PLAN,
      DEFAULT_PROFILE.diet ?? 'non-veg',
      [],
      MEAL_LIBRARY,
      undefined,
      'rotate'
    );
    setState((prev) => ({
      profile: {
        ...DEFAULT_PROFILE,
        householdServings: 1,
        excludedAllergens: [],
      },
      weekPlan: DEFAULT_WEEK_PLAN,
      nextWeekPlan: resetNextWeek,
      multipliers: createInitialPortionMultipliers(),
      consumed: createInitialConsumedState(),
      hydration: createInitialHydrationState(),
      batchDone: {},
      nextWeekPrepDone: {},
      pantryChecked: {},
      selectedDay: getCurrentDayOfWeek(),
      customFoods: prev.customFoods,
      customMeals: prev.customMeals,
      onboardingComplete: prev.onboardingComplete,
      weekHistory: prev.weekHistory,
      aiLocalPlan: prev.aiLocalPlan,
      isAiPlanActive: false,
      labReport: prev.labReport,
      labHistory: prev.labHistory,
      aiConsentGranted: prev.aiConsentGranted,
      textSize: prev.textSize,
      activeHealthModules: prev.activeHealthModules,
      affiliateConfig: {
        ...prev.affiliateConfig,
        storePlatform: REGIONS[DEFAULT_PROFILE.locationId].defaultStorePlatform,
        affiliateTag: DEFAULT_AMAZON_PARTNER_TAG,
      },
    }));
    showToast('Plan reset to default schedule', () => {
      setState(snapshot);
      setToast(null);
    });
  };

  const handleSetAiConsent = (granted: boolean) => {
    setState((prev) => ({ ...prev, aiConsentGranted: granted }));
    onSyncConsent?.(granted);
    showToast(
      granted
        ? 'External Gemini AI processing enabled'
        : 'External Gemini AI paused (offline-only mode)'
    );
  };

  const handleConfirmVoiceOrPhoto = (payload: {
    action: 'consume' | 'plan';
    day: DayOfWeek;
    slot: MealSlot;
    mealId?: string;
    note: string;
  }) => {
    const snapshotWeek = state.weekPlan;
    const snapshotConsumed = state.consumed;
    const targetMeal = payload.mealId ? activeMealsById[payload.mealId] : undefined;

    setState((prev) => ({
      ...prev,
      weekPlan:
        payload.mealId && activeMealsById[payload.mealId]
          ? {
              ...prev.weekPlan,
              [payload.day]: { ...prev.weekPlan[payload.day], [payload.slot]: payload.mealId },
            }
          : prev.weekPlan,
      consumed:
        payload.action === 'consume'
          ? {
              ...prev.consumed,
              [payload.day]: { ...prev.consumed[payload.day], [payload.slot]: true },
            }
          : prev.consumed,
    }));

    const label = targetMeal ? targetMeal.name : SLOT_LABELS[payload.slot];
    showToast(
      payload.action === 'consume'
        ? `Quick-logged ${label} (${payload.day} ${SLOT_LABELS[payload.slot]})`
        : `Scheduled ${label} for ${payload.day} ${SLOT_LABELS[payload.slot]}`,
      () => {
        setState((prev) => ({
          ...prev,
          weekPlan: snapshotWeek,
          consumed: snapshotConsumed,
        }));
        setToast(null);
      }
    );
  };

  const handleLabReportGenerated = (report: LabAiInsightReport, sourceLabel = 'Lab Analysis') => {
    const entry: LabHistoryEntry = {
      id: report.id || `lab_${Date.now()}`,
      analyzedAt: report.generatedAt || new Date().toISOString(),
      mode: report.mode,
      sourceLabel,
      report,
    };
    setState((prev) => ({
      ...prev,
      labReport: report,
      labHistory: [entry, ...prev.labHistory.filter((item) => item.id !== entry.id)].slice(0, 15),
    }));
  };

  const handleSelectLabHistoryEntry = (entry: LabHistoryEntry) => {
    setState((prev) => ({ ...prev, labReport: entry.report }));
    showToast(`Loaded lab analysis: ${entry.sourceLabel}`);
  };

  const handleDeleteLabHistoryEntry = (entryId: string) => {
    setState((prev) => {
      const nextHistory = prev.labHistory.filter((item) => item.id !== entryId);
      const nextReport =
        prev.labReport?.id === entryId ? (nextHistory[0]?.report ?? null) : prev.labReport;
      return { ...prev, labHistory: nextHistory, labReport: nextReport };
    });
    showToast('Removed saved lab report from device');
  };

  const handleExportBackupJson = () => {
    const payload = {
      app: 'HydraPrep',
      version: 2,
      exportedAt: new Date().toISOString(),
      state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `hydraprep-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    showToast('Exported full HydraPrep backup (JSON)');
  };

  const handleImportBackupJson = (rawJson: string): { ok: boolean; message: string } => {
    const validation = validateHydraPrepBackup(rawJson);
    if (!validation.ok) {
      return { ok: false, message: validation.error };
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(validation.data));
      setState(loadInitialState());
      showToast('Restored HydraPrep backup from JSON');
      return { ok: true, message: 'Backup restored successfully.' };
    } catch {
      return { ok: false, message: 'Could not save imported backup to local storage.' };
    }
  };

  const handleClearAllLocalData = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    setState(loadInitialState());
    showToast('Cleared all local HydraPrep data from this device');
  };

  const handleToggleTextSize = () => {
    setState((prev) => {
      const nextMode: TextSizeMode = prev.textSize === 'large' ? 'standard' : 'large';
      showToast(
        nextMode === 'large'
          ? 'Large text comfort mode enabled'
          : 'Switched back to standard text size'
      );
      return { ...prev, textSize: nextMode };
    });
  };

  const handleExportGroceryCsv = () => {
    const region = REGIONS[state.profile.locationId] ?? REGIONS.hyderabad;
    const servings = state.profile.householdServings ?? 1;
    const grocery = aggregateWeeklyGrocery(
      state.weekPlan,
      state.multipliers,
      activeMealsById,
      localizedFoodsById,
      servings
    );
    const header = [
      'Ingredient',
      'Local Name',
      `${region.shortLabel} Market Channel`,
      'Weekly Quantity',
      'Total Grams',
      `Estimated Cost (${region.currencyCode})`,
      'Primary Hormonal Pathway',
      'Store / Affiliate Link',
    ];
    const rows = grocery.items.map((item) => {
      const link = buildIngredientPurchaseLink(item.food, state.affiliateConfig);
      return [
        `"${item.food.name.replace(/"/g, '""')}"`,
        `"${item.food.localName.replace(/"/g, '""')}"`,
        `"${region.marketChannelLabels[item.food.marketChannel].replace(/"/g, '""')}"`,
        `"${item.practicalQuantityLabel}"`,
        String(item.totalGrams),
        String(item.totalCostInr),
        `"${item.food.primaryPathway}"`,
        `"${link.url.replace(/"/g, '""')}"`,
      ];
    });
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `hydraprep-${state.profile.locationId}-grocery-${state.profile.weightKg}kg.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return {
    state,
    setState,
    targets,
    hydrationTarget,
    localizedFoods,
    localizedFoodsById,
    activeMealLibrary,
    activeMealsById,
    activeBatchTasks,
    toast,
    setToast,
    showToast,
    skipNote,
    setSkipNote,
    DEFAULT_AMAZON_PARTNER_TAG,
    handleChangeLocation,
    handleChangeDiet,
    handleToggleHealthModule,
    handleApplyOnboarding,
    handleAddMealToPlan,
    handleStartNewWeek,
    handleScaleWeekToTarget,
    handleAdaptWeekDifficulty,
    handleAdjustHydration,
    handleChangeHouseholdServings,
    handleAdaptWeekAllergens,
    handleAiPlanGenerated,
    handleApplyAiPlan,
    handleRestoreCuratedPlan,
    handleToggleConsumed,
    handleMarkAllDayConsumed,
    handleChangeMultiplier,
    handleSelectMealForSwap,
    handleGenerateNextWeek,
    handlePromoteNextWeek,
    handleToggleNextWeekPrepTask,
    handleToggleBatchTask,
    handleTogglePantryItem,
    handleClearPantryChecked,
    handleAddCustomFood,
    handleDeleteCustomFood,
    handleResetDefaults,
    handleSetAiConsent,
    handleConfirmVoiceOrPhoto,
    handleLabReportGenerated,
    handleSelectLabHistoryEntry,
    handleDeleteLabHistoryEntry,
    handleExportBackupJson,
    handleImportBackupJson,
    handleClearAllLocalData,
    handleToggleTextSize,
    handleExportGroceryCsv,
  };
}
