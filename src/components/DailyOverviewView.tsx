import { lazy, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Droplets,
  ExternalLink,
  Mic,
  Minus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { DAYS_OF_WEEK, MEAL_SLOTS } from '../data/hyderabadMeals';
import { getAgeGroupForAge, getAgeGuidanceForSex, getWeightClassForWeight, REGIONS } from '../data/regions';
import type {
  AffiliateLinkConfig,
  AllergenId,
  BiologicalSex,
  ConsumedState,
  DayMealSelection,
  DayOfWeek,
  MacroTargets,
  MealDifficulty,
  MealSlot,
  MealTemplate,
  PortionMultipliers,
  UserProfile,
  WeeklyArchiveEntry,
  WholeFood,
} from '../types/nutrition';
import { buildIngredientPurchaseLink } from '../utils/links';
import { computeConsistencyMetrics, getNextUnloggedSlot } from '../utils/habits';
import {
  ALLERGEN_OPTIONS,
  computeDayTotals,
  computeMealNutrition,
  formatCurrency,
  getInclusivePathwayLabel,
  getMealAllergens,
  getMealDifficulty,
  getMealDifficultyRank,
  getCurrentDayOfWeek,
  getMicroSubtitles,
  isMealSafeForAllergens,
  matchesDifficultyFilter,
  MEAL_DIFFICULTIES,
  MEALS_BY_ID,
} from '../utils/nutrition';
import {
  analyzeDailyNutritionIntelligence,
  type TrackedNutrientKey,
} from '../utils/nutritionIntelligence';
import { SocialShareBar } from './SocialShareBar';

const WeeklyAdherenceBarChart = lazy(() =>
  import('./WeeklyAdherenceBarChart').then((m) => ({ default: m.WeeklyAdherenceBarChart }))
);
const WeeklyMacroTrendChart = lazy(() =>
  import('./WeeklyMacroTrendChart').then((m) => ({ default: m.WeeklyMacroTrendChart }))
);

interface DailyOverviewViewProps {
  profile: UserProfile;
  targets: MacroTargets;
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  weekPlan: Record<DayOfWeek, DayMealSelection>;
  multipliers: PortionMultipliers;
  consumed: ConsumedState;
  foodsById: Record<string, WholeFood>;
  mealsById?: Record<string, MealTemplate>;
  affiliateConfig: AffiliateLinkConfig;
  onToggleConsumed: (day: DayOfWeek, slot: MealSlot) => void;
  onChangeMultiplier: (day: DayOfWeek, slot: MealSlot, value: number) => void;
  onOpenSwapModal: (day: DayOfWeek, slot: MealSlot) => void;
  onOpenCookMode?: (day: DayOfWeek, slot: MealSlot) => void;
  onMarkAllDayConsumed: (day: DayOfWeek, value: boolean) => void;
  onScaleWeekToTarget: () => void;
  onAdaptWeekDifficulty?: (maxDifficulty: MealDifficulty) => void;
  onAdaptWeekAllergens?: () => void;
  onResetDefaults: () => void;
  hydrationGlasses?: number;
  hydrationTarget?: number;
  onAdjustHydration?: (delta: number) => void;
  weekHistory?: WeeklyArchiveEntry[];
  onStartNewWeek?: () => void;
  activeAiLocation?: string | null;
  onOpenAiPlanner?: () => void;
  onOpenQuickLog?: () => void;
  onJumpToNextWeek?: () => void;
  onboardingSlot?: ReactNode;
}

const PORTION_OPTIONS = [0.75, 1, 1.25];

const DIFFICULTY_TEXT_STYLE: Record<MealDifficulty, string> = {
  Easy: 'text-[#174d3b] dark:text-emerald-300 font-semibold',
  Moderate: 'text-amber-700 dark:text-amber-300 font-semibold',
  Pro: 'text-indigo-700 dark:text-indigo-300 font-semibold',
};

const SEX_LABELS: Record<BiologicalSex, string> = {
  female: 'Female',
  male: 'Male',
  neutral: 'Neutral',
};

export function DailyOverviewView({
  profile,
  targets,
  selectedDay,
  onSelectDay,
  weekPlan,
  multipliers,
  consumed,
  foodsById,
  mealsById = MEALS_BY_ID,
  affiliateConfig,
  onToggleConsumed,
  onChangeMultiplier,
  onOpenSwapModal,
  onOpenCookMode,
  onMarkAllDayConsumed,
  onScaleWeekToTarget,
  onAdaptWeekDifficulty,
  onAdaptWeekAllergens,
  onResetDefaults,
  hydrationGlasses = 0,
  hydrationTarget = 10,
  onAdjustHydration,
  weekHistory = [],
  onStartNewWeek,
  activeAiLocation = null,
  onOpenAiPlanner,
  onOpenQuickLog,
  onJumpToNextWeek,
  onboardingSlot,
}: DailyOverviewViewProps) {
  const [expandedMeals, setExpandedMeals] = useState<Record<string, boolean>>({});
  const [difficultyFilter, setDifficultyFilter] = useState<MealDifficulty | 'all'>('all');
  const [showInsights, setShowInsights] = useState(true);
  const moreMenuRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current?.open && !moreMenuRef.current.contains(e.target as Node)) {
        moreMenuRef.current.open = false;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && moreMenuRef.current?.open) {
        moreMenuRef.current.open = false;
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);


  const region = REGIONS[profile.locationId] ?? REGIONS.hyderabad;
  const sex: BiologicalSex = profile.sex ?? 'male';
  const excludedAllergens: AllergenId[] = profile.excludedAllergens ?? [];
  const ageGroup = getAgeGroupForAge(profile.age);
  const ageGuidance = getAgeGuidanceForSex(profile.age, sex);
  const weightClass = getWeightClassForWeight(profile.weightKg);
  const microSubtitles = getMicroSubtitles(sex);

  const daySelection = weekPlan[selectedDay];
  const dayMults = multipliers[selectedDay];
  const dayConsumed = consumed[selectedDay];

  const { planned, consumed: eaten, consumedCount } = computeDayTotals(
    daySelection,
    dayMults,
    dayConsumed,
    mealsById,
    foodsById
  );

  const fatFloorGrams = Math.round(profile.weightKg * 0.9);
  const fatFloorMet = planned.fatG >= fatFloorGrams;
  const budgetMet = planned.costInr <= targets.dailyBudgetInr;
  const calPct = Math.min(100, Math.round((eaten.calories / targets.calories) * 100));
  const plannedCalPct = Math.min(100, Math.round((planned.calories / targets.calories) * 100));
  const calGapRatio = Math.abs(planned.calories - targets.calories) / targets.calories;
  const consistency = computeConsistencyMetrics(
    weekPlan,
    multipliers,
    consumed,
    targets,
    foodsById,
    mealsById
  );
  const nextSlot = getNextUnloggedSlot(dayConsumed);

  // --- Feature 1: time-based next-meal nudge (ticks every minute) ---
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const timeHint = useMemo(
    () => new Date(nowMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    [nowMs]
  );
  const nudgeSlot = useMemo(() => {
    const now = new Date(nowMs);
    const hm = now.getHours() * 60 + now.getMinutes();
    const range = (s: string): [number, number] => {
      const re = /(\d{1,2}):(\d{2})/g;
      const a = re.exec(s);
      const b = re.exec(s);
      const start = a ? Number(a[1]) * 60 + Number(a[2]) : 0;
      const end = b ? Number(b[1]) * 60 + Number(b[2]) : start + 90;
      return [start, end];
    };
    const candidates: Array<{ meta: (typeof MEAL_SLOTS)[number]; delta: number }> = [];
    for (const meta of MEAL_SLOTS) {
      if (consumed[selectedDay][meta.id]) continue;
      const [start, end] = range(meta.timeWindow);
      if (hm >= start - 15) candidates.push({ meta, delta: hm - start });
      else if (hm >= end + 30) candidates.push({ meta, delta: hm - end - 30 });
    }
    candidates.sort((a, b) => a.delta - b.delta);
    return candidates[0]?.meta ?? null;
  }, [nowMs, consumed, selectedDay]);

  // --- Feature 2: streak of consecutive active days with planned meals (ends today) ---
  const streakDays = useMemo(() => {
    const todayIdx = DAYS_OF_WEEK.indexOf(getCurrentDayOfWeek(new Date()));
    let streak = 0;
    for (let i = todayIdx; i >= 0; i--) {
      const day = DAYS_OF_WEEK[i];
      if (day && Object.values(weekPlan[day]).some(Boolean)) streak += 1;
      else break;
    }
    return streak;
  }, [weekPlan]);
  const nextSlotMeta = nextSlot
    ? MEAL_SLOTS.find((s) => s.id === nextSlot.slot)
    : null;

  const visibleSlots = MEAL_SLOTS.filter((slotMeta) => {
    const meal = mealsById[daySelection[slotMeta.id]];
    if (!meal) return false;
    return matchesDifficultyFilter(meal, difficultyFilter);
  });

  const weekHasMealsAboveFilter =
    difficultyFilter === 'Easy' || difficultyFilter === 'Moderate'
      ? DAYS_OF_WEEK.some((day) =>
          (['breakfast', 'lunch', 'snack', 'dinner'] as MealSlot[]).some((slot) => {
            const meal = mealsById[weekPlan[day][slot]];
            if (!meal) return false;
            return getMealDifficultyRank(getMealDifficulty(meal)) > getMealDifficultyRank(difficultyFilter);
          })
        )
      : false;

  const allergenConflictCount =
    excludedAllergens.length > 0
      ? DAYS_OF_WEEK.reduce((count, day) => {
          return (
            count +
            (['breakfast', 'lunch', 'snack', 'dinner'] as MealSlot[]).filter((slot) => {
              const meal = mealsById[weekPlan[day][slot]];
              return meal ? !isMealSafeForAllergens(meal, excludedAllergens, foodsById) : false;
            }).length
          );
        }, 0)
      : 0;

  const hydrationPct = Math.min(100, Math.round((hydrationGlasses / Math.max(1, hydrationTarget)) * 100));
  const hydrationLiters = (hydrationGlasses * 0.25).toFixed(2);
  const hydrationTargetLiters = (hydrationTarget * 0.25).toFixed(2);
  const allergenLabelsById = Object.fromEntries(ALLERGEN_OPTIONS.map((o) => [o.id, o.label]));

  const toggleExpand = (slot: MealSlot) => {
    setExpandedMeals((prev) => ({ ...prev, [slot]: !prev[slot] }));
  };

  const nutritionIntelligence = useMemo(
    () =>
      analyzeDailyNutritionIntelligence(
        daySelection,
        dayMults,
        targets,
        profile,
        foodsById,
        mealsById
      ),
    [daySelection, dayMults, targets, profile, foodsById, mealsById]
  );

  const microGauges: Array<{
    key: TrackedNutrientKey;
    label: string;
    subtitle: string;
    consumed: number;
    planned: number;
    target: number;
    unit: string;
  }> = [
    {
      key: 'zincMg',
      label: 'Zinc',
      subtitle: microSubtitles.zinc,
      consumed: eaten.zincMg,
      planned: planned.zincMg,
      target: targets.zincMg,
      unit: 'mg',
    },
    {
      key: 'magnesiumMg',
      label: 'Magnesium',
      subtitle: microSubtitles.magnesium,
      consumed: eaten.magnesiumMg,
      planned: planned.magnesiumMg,
      target: targets.magnesiumMg,
      unit: 'mg',
    },
    {
      key: 'seleniumMcg',
      label: 'Selenium',
      subtitle: microSubtitles.selenium,
      consumed: eaten.seleniumMcg,
      planned: planned.seleniumMcg,
      target: targets.seleniumMcg,
      unit: 'mcg',
    },
    {
      key: 'nitratesMg',
      label: 'Dietary Nitrates',
      subtitle: microSubtitles.nitrates,
      consumed: eaten.nitratesMg,
      planned: planned.nitratesMg,
      target: targets.nitratesMg,
      unit: 'mg',
    },
  ];

  return (
    <div className="space-y-6">
      {onboardingSlot}

      {/* Contextual Header & Day Selector */}
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-3.5 xl:gap-4">
        <div className="flex items-start justify-between gap-3 xl:block">
          <div className="space-y-1 min-w-0">
            <p className="text-xs text-slate-500 font-medium">
              {SEX_LABELS[sex]} · {profile.age} yrs ({ageGroup.id}) · {profile.weightKg} kg ({weightClass.rangeLabel}) ·{' '}
              {activeAiLocation ? `AI Local Plan: ${activeAiLocation}` : region.label}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-950 text-balance">
              {selectedDay} Nutrition &amp; Meal Plan
            </h2>
          </div>

          <details ref={moreMenuRef} className="relative shrink-0 xl:hidden">
            <summary className="list-none [&::-webkit-details-marker]:hidden hp-btn-secondary px-2.5 min-w-[44px] min-h-[44px] cursor-pointer select-none">
              <MoreHorizontal className="w-4 h-4 text-slate-600" />
              <span className="sr-only">More plan actions</span>
            </summary>
            <div
              role="menu"
              aria-label="More plan actions"
              className="absolute right-0 z-30 mt-1.5 w-64 p-1.5 bg-white border border-slate-900/[0.09] rounded-xl shadow-[var(--hp-shadow-elevated)]"
            >
              {onOpenAiPlanner && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                    onOpenAiPlanner();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] text-xs font-medium text-slate-700 hover:bg-slate-900/[0.04] hover:text-slate-950 rounded-lg text-left transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#174d3b]" />
                  AI Local Plan
                </button>
              )}
              {calGapRatio > 0.08 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                    onScaleWeekToTarget();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] text-xs font-medium text-slate-700 hover:bg-slate-900/[0.04] hover:text-slate-950 rounded-lg text-left transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#174d3b]" />
                  Scale portions to {targets.calories} kcal
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                  onMarkAllDayConsumed(selectedDay, consumedCount < 4);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] text-xs font-medium text-slate-700 hover:bg-slate-900/[0.04] hover:text-slate-950 rounded-lg text-left transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-[#174d3b]" />
                {consumedCount === 4 ? 'Uncheck all meals' : 'Mark all meals eaten'}
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                  onResetDefaults();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] text-xs font-medium text-slate-500 hover:bg-slate-900/[0.04] hover:text-slate-900 rounded-lg text-left transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset plan
              </button>
            </div>
          </details>
        </div>

        <div className="flex items-center gap-2 w-full xl:w-auto">
          <div
            role="tablist"
            aria-label="Select day of week"
            className="flex-1 xl:flex-initial grid grid-cols-7 sm:inline-flex items-center p-0.5 bg-base-300 border border-base-content/10 rounded-[10px] gap-0.5"
          >
            {DAYS_OF_WEEK.map((day) => {
              const isSelected = day === selectedDay;
              return (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectDay(day)}
                  className={`px-1 sm:px-3 py-1.5 min-h-[44px] lg:min-h-[34px] text-xs rounded-[8px] transition-all duration-150 whitespace-nowrap text-center ${
                    isSelected
                      ? 'bg-base-200 text-base-content font-semibold shadow-xs ring-1 ring-base-content/10'
                      : 'text-base-content/70 hover:text-base-content font-medium'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <details className="relative shrink-0 hidden xl:block">
            <summary className="list-none [&::-webkit-details-marker]:hidden hp-btn-secondary lg:min-h-[38px] px-2.5 lg:min-w-[38px] cursor-pointer select-none">
              <MoreHorizontal className="w-4 h-4 text-slate-600" />
              <span className="sr-only">More plan actions</span>
            </summary>
            <div
              role="menu"
              aria-label="More plan actions"
              className="absolute right-0 z-30 mt-1.5 w-64 p-1.5 bg-white border border-slate-900/[0.09] rounded-xl shadow-[var(--hp-shadow-elevated)]"
            >
              {onOpenAiPlanner && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                    onOpenAiPlanner();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 hover:bg-slate-900/[0.04] hover:text-slate-950 rounded-lg text-left transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#174d3b]" />
                  AI Local Plan
                </button>
              )}
              {calGapRatio > 0.08 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                    onScaleWeekToTarget();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 hover:bg-slate-900/[0.04] hover:text-slate-950 rounded-lg text-left transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#174d3b]" />
                  Scale portions to {targets.calories} kcal
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                  onMarkAllDayConsumed(selectedDay, consumedCount < 4);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 hover:bg-slate-900/[0.04] hover:text-slate-950 rounded-lg text-left transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-[#174d3b]" />
                {consumedCount === 4 ? 'Uncheck all meals' : 'Mark all meals eaten'}
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                  onResetDefaults();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-500 hover:bg-slate-900/[0.04] hover:text-slate-900 rounded-lg text-left transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset plan
              </button>
            </div>
          </details>
        </div>
      </div>

      {/* Immediate 1-Tap Next Meal Focus Strip (Fitts's Law Primary Action) */}
      <section
        aria-label="Next Meal Action and Weekly Progress"
        className="hp-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
      >
        <div className="space-y-2.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-semibold text-slate-950">
              {nextSlot
                ? `Next up: ${nextSlot.label}${nextSlotMeta ? ` · ${nextSlotMeta.timeWindow}` : ''}`
                : `${selectedDay} All 4 Meals Complete`}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#174d3b] font-medium">
              Week {consistency.loggedMealsCount}/{consistency.totalMealsCount} ({consistency.adherencePct}%)
            </span>
            {streakDays > 1 && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-slate-600">{streakDays}-day streak</span>
              </>
            )}
          </div>

          <p className="text-xs sm:text-[13.5px] text-slate-600 leading-relaxed">
            {consistency.headline}
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono tabular-nums text-xs sm:text-[13px] text-slate-500">
            <span>
              <strong className="font-semibold text-slate-950">{eaten.calories}</strong> / {planned.calories} kcal
            </span>
            <span>
              <strong className="font-semibold text-slate-950">{eaten.proteinG}g</strong> / {planned.proteinG}g protein
            </span>
            <span className="text-sky-700 dark:text-sky-300 font-medium">
              {hydrationGlasses}/{hydrationTarget} water
            </span>
          </div>

          <div className="max-w-md pt-0.5">
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#174d3b] rounded-full transition-all duration-300"
                style={{ width: `${calPct}%` }}
              />
            </div>
          </div>

          {nudgeSlot && nudgeSlot.id !== nextSlot?.slot && (
            <p
              role="status"
              aria-live="polite"
              className="text-xs font-medium text-amber-700 pt-0.5"
            >
              It’s {timeHint} — {nudgeSlot.label} is overdue.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2 shrink-0">
          {consistency.loggedMealsCount > 0 && onStartNewWeek && (
            <button
              type="button"
              onClick={onStartNewWeek}
              className="hp-btn-secondary w-full sm:w-auto text-xs"
            >
              Archive &amp; New Week
            </button>
          )}

          {onOpenQuickLog && (
            <button
              type="button"
              onClick={onOpenQuickLog}
              aria-label="Open Quick Log by Voice or Photo"
              className="hp-btn-soft w-full sm:w-auto px-3.5 text-xs sm:text-[13px]"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Quick Log</span>
            </button>
          )}

          {nextSlot ? (
            <button
              type="button"
              onClick={() => onToggleConsumed(selectedDay, nextSlot.slot)}
              className="hp-btn-primary w-full sm:w-auto px-4 text-xs sm:text-[13.5px]"
            >
              <Check className="w-4 h-4" />
              <span>Log {selectedDay} {nextSlot.label}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174d3b] px-3 py-2 whitespace-nowrap">
              <Check className="w-4 h-4" />
              <span>{selectedDay} 4/4 Complete</span>
            </span>
          )}
        </div>
      </section>

      {/* Daily Meal Prep Schedule — Elevated Above Deep Analytics (Meal-First Hierarchy) */}
      <section
        aria-label={`${selectedDay} Meal Schedule`}
        className="block space-y-3.5"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-display text-[15px] sm:text-base font-semibold text-slate-950">
              {selectedDay} Meal Prep Schedule
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {planned.calories} kcal · {formatCurrency(planned.costInr, profile.locationId)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter daily meals by difficulty"
              className="inline-flex items-center p-0.5 bg-base-300 border border-base-content/10 rounded-[10px] gap-0.5"
            >
              {(['all', ...MEAL_DIFFICULTIES] as const).map((level) => {
                const isSelected = difficultyFilter === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setDifficultyFilter(level)}
                    className={`px-3 py-1.5 min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-[34px] text-xs rounded-[8px] transition-all duration-150 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-base-200 text-base-content font-semibold shadow-xs ring-1 ring-base-content/10'
                        : 'text-base-content/70 hover:text-base-content font-medium'
                    }`}
                  >
                    {level === 'all' ? 'All' : level}
                  </button>
                );
              })}
            </div>

            {weekHasMealsAboveFilter &&
              onAdaptWeekDifficulty &&
              (difficultyFilter === 'Easy' || difficultyFilter === 'Moderate') && (
                <button
                  type="button"
                  onClick={() => onAdaptWeekDifficulty(difficultyFilter)}
                  className="hp-btn-soft lg:min-h-[36px] text-xs"
                >
                  {difficultyFilter === 'Easy'
                    ? 'Adapt Week to Easy'
                    : 'Adapt Week to <= Moderate'}
                </button>
              )}
          </div>
        </div>

        <div className="hp-card divide-y divide-slate-900/[0.06] overflow-hidden">
          {visibleSlots.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">
                No {difficultyFilter} meals scheduled for {selectedDay}.
              </p>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                Show all meals to swap individual slots, or adapt your weekly prep plan to match
                your available cooking time and skill.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDifficultyFilter('all')}
                  className="hp-btn-secondary px-4 text-xs"
                >
                  Show All Meals
                </button>
                {(difficultyFilter === 'Easy' || difficultyFilter === 'Moderate') &&
                  onAdaptWeekDifficulty && (
                    <button
                      type="button"
                      onClick={() => onAdaptWeekDifficulty(difficultyFilter)}
                      className="hp-btn-primary px-4 text-xs"
                    >
                      {difficultyFilter === 'Easy'
                        ? 'Switch Week to Easy Meals'
                        : 'Switch Week to <= Moderate'}
                    </button>
                  )}
              </div>
            </div>
          ) : (
            visibleSlots.map((slotMeta) => {
              const mealId = daySelection[slotMeta.id];
              const meal = mealsById[mealId];
              if (!meal) return null;

              const mult = dayMults[slotMeta.id] ?? 1;
              const isConsumed = dayConsumed[slotMeta.id];
              const stats = computeMealNutrition(meal, mult, foodsById);
              const difficulty = getMealDifficulty(meal);
              const isExpanded = Boolean(expandedMeals[slotMeta.id]);
              const inclusiveFocus = getInclusivePathwayLabel(meal.focusTag, sex);
              const conflictingAllergens =
                excludedAllergens.length > 0
                  ? getMealAllergens(meal, foodsById).filter((a) => excludedAllergens.includes(a))
                  : [];

              return (
                <div
                  key={slotMeta.id}
                  className={`p-5 sm:px-6 sm:py-5 transition-colors ${
                    isConsumed ? 'bg-slate-50/70' : 'bg-white hover:bg-slate-50/40'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleConsumed(selectedDay, slotMeta.id)}
                        aria-pressed={isConsumed}
                        aria-label={`Mark ${slotMeta.label} (${meal.name}) as ${isConsumed ? 'not eaten' : 'eaten'}`}
                        className={`mt-0.5 w-11 h-11 lg:w-9 lg:h-9 rounded-[10px] border flex items-center justify-center shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174d3b] ${
                          isConsumed
                            ? 'bg-[#174d3b] border-[#174d3b] text-white shadow-xs'
                            : 'bg-white border-slate-300 text-slate-300 hover:border-[#174d3b] hover:text-[#174d3b]'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{slotMeta.label}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{slotMeta.timeWindow}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className={DIFFICULTY_TEXT_STYLE[difficulty]}>{difficulty}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{meal.prepTimeMinutes}m</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span>{inclusiveFocus}</span>
                          {conflictingAllergens.length > 0 && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700">
                                Contains {conflictingAllergens.map((id) => allergenLabelsById[id] ?? id).join(', ')}
                              </span>
                            </>
                          )}
                        </div>

                        <h4
                          className={`font-display text-[15.5px] sm:text-[17px] font-semibold leading-snug ${
                            isConsumed ? 'text-slate-400 line-through' : 'text-slate-950'
                          }`}
                        >
                          {meal.name}
                        </h4>

                        <p className="text-[13px] sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                          {meal.hormonalBenefit}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-1 text-xs sm:text-[13px] font-mono tabular-nums text-slate-500">
                          <span className="font-semibold text-slate-900">{stats.calories} kcal</span>
                          <span>{stats.proteinG}g P</span>
                          <span>{stats.carbsG}g C</span>
                          <span>{stats.fatG}g F</span>
                          <span>Zn {stats.zincMg}mg</span>
                          <span>Mg {stats.magnesiumMg}mg</span>
                          <span>NO3 {stats.nitratesMg}mg</span>
                          <span className="font-semibold text-[#174d3b]">
                            {formatCurrency(stats.costInr, profile.locationId)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Meal Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 lg:pl-4">
                      <div
                        role="group"
                        aria-label={`Portion multiplier for ${slotMeta.label}`}
                        className="inline-flex items-center p-0.5 bg-base-300 border border-base-content/10 rounded-[10px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const i = PORTION_OPTIONS.indexOf(mult);
                            const prev = PORTION_OPTIONS[Math.max(0, (i === -1 ? 1 : i) - 1)];
                            if (prev !== mult) onChangeMultiplier(selectedDay, slotMeta.id, prev);
                          }}
                          disabled={(PORTION_OPTIONS.indexOf(mult) === 0 && mult === PORTION_OPTIONS[0]) || mult <= PORTION_OPTIONS[0]}
                          aria-label={`Decrease portion of ${slotMeta.label}`}
                          className="inline-flex items-center justify-center w-11 lg:w-8 min-h-[44px] lg:min-h-[32px] rounded-[7px] text-slate-600 hover:text-slate-950 hover:bg-white disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span
                          className="min-w-[38px] text-center text-xs font-mono tabular-nums font-semibold text-slate-900"
                          aria-live="polite"
                        >
                          {mult}×
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const i = PORTION_OPTIONS.indexOf(mult);
                            const next = PORTION_OPTIONS[Math.min(PORTION_OPTIONS.length - 1, (i === -1 ? 1 : i) + 1)];
                            if (next !== mult) onChangeMultiplier(selectedDay, slotMeta.id, next);
                          }}
                          disabled={mult >= PORTION_OPTIONS[PORTION_OPTIONS.length - 1]}
                          aria-label={`Increase portion of ${slotMeta.label}`}
                          className="inline-flex items-center justify-center w-11 lg:w-8 min-h-[44px] lg:min-h-[32px] rounded-[7px] text-slate-600 hover:text-slate-950 hover:bg-white disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {onOpenCookMode && (
                        <button
                          type="button"
                          onClick={() => onOpenCookMode(selectedDay, slotMeta.id)}
                          aria-label={`Open step-by-step Cook Mode for ${slotMeta.label}`}
                          className="hp-btn-soft lg:min-h-[36px] px-3 text-xs"
                        >
                          <ChefHat className="w-3.5 h-3.5" />
                          <span>Cook</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenSwapModal(selectedDay, slotMeta.id)}
                        aria-label={`Swap ${slotMeta.label} meal`}
                        className="hp-btn-secondary lg:min-h-[36px] px-3 text-xs"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                        <span>Swap</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleExpand(slotMeta.id)}
                        aria-expanded={isExpanded}
                        aria-label={`Toggle ingredients and prep for ${slotMeta.label}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-950 hover:bg-slate-900/[0.05] rounded-[10px] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Prep</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Ingredients & Prep Steps */}
                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <h5 className="text-sm sm:text-base font-semibold text-slate-800 mb-2">
                          Whole-Food Ingredients ({mult}× portion)
                        </h5>
                        <table className="w-full text-sm sm:text-base">
                          <tbody className="divide-y divide-slate-100">
                            {meal.ingredients.map((ing) => {
                              const food = foodsById[ing.foodId];
                              if (!food) return null;
                              const scaledGrams = Math.round(ing.grams * mult);
                              const scaledCost = (scaledGrams / 100) * food.pricePer100gInr;
                              const link = buildIngredientPurchaseLink(food, affiliateConfig);
                              return (
                                <tr key={ing.foodId}>
                                  <td className="py-2 pr-2 text-slate-800">
                                    <span className="font-medium">{food.name}</span>
                                    {ing.prepNote && (
                                      <span className="text-slate-500"> · {ing.prepNote}</span>
                                    )}
                                  </td>
                                  <td className="py-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                    {scaledGrams} g
                                  </td>
                                  <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                    {formatCurrency(scaledCost, profile.locationId)}
                                  </td>
                                  <td className="py-2 pl-3 text-right whitespace-nowrap">
                                    <a
                                      href={link.url}
                                      target="_blank"
                                      rel="noopener noreferrer sponsored"
                                      aria-label={`Buy ${food.name} (${link.sourceLabel})`}
                                      className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-[30px] px-1.5 text-sm sm:text-base font-medium text-teal-700 hover:text-teal-900 underline-offset-2 hover:underline"
                                    >
                                      <span>{link.isCustom ? 'Link' : 'Buy'}</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div>
                        <h5 className="text-sm sm:text-base font-semibold text-slate-800 mb-2">
                          Preparation Steps
                        </h5>
                        <ol className="space-y-2 text-sm sm:text-base text-slate-600 list-decimal list-inside">
                          {meal.prepSteps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Primary 4-Column Summary Strip */}
      <section
        aria-label="Daily Nutrition and Budget Summary"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="hp-card p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Daily Calories</span>
            <span className="font-mono tabular-nums text-slate-600">{consumedCount}/4 meals</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {eaten.calories}
            </span>
            <span className="font-mono tabular-nums text-sm text-slate-500">
              / {planned.calories} plan · {targets.calories} goal
            </span>
          </div>
          <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-slate-300 rounded-full"
              style={{ width: `${plannedCalPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-teal-700 rounded-full transition-all duration-200"
              style={{ width: `${calPct}%` }}
            />
          </div>
        </div>

        <div className="hp-card p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Protein & Carbs</span>
            <span className="font-mono tabular-nums text-teal-700 font-semibold">
              {Math.round((planned.proteinG / targets.proteinG) * 100)}% protein
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-0.5">
            <div>
              <span className="block text-xs text-slate-500">Protein</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-slate-900">
                {eaten.proteinG}g
              </span>
              <span className="font-mono tabular-nums text-sm text-slate-500">
                {' '}
                / {planned.proteinG}g
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Carbs</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-slate-900">
                {eaten.carbsG}g
              </span>
              <span className="font-mono tabular-nums text-sm text-slate-500">
                {' '}
                / {planned.carbsG}g
              </span>
            </div>
          </div>
          <p className="text-sm text-slate-500 font-mono tabular-nums">
            Goal: {targets.proteinG}g P · {targets.carbsG}g C · {planned.fiberG}g fiber
          </p>
        </div>

        <div className="hp-card p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Essential Healthy Fats</span>
            <span className={`font-semibold ${fatFloorMet ? 'text-teal-700' : 'text-amber-700'}`}>
              {fatFloorMet ? 'Healthy Floor Met' : 'Below 0.9g/kg'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {eaten.fatG}g
            </span>
            <span className="font-mono tabular-nums text-sm text-slate-500">
              / {planned.fatG}g plan · {targets.fatG}g goal
            </span>
          </div>
          <p className="text-sm text-slate-500 font-mono tabular-nums">
            Daily minimum: {fatFloorGrams}g (eggs, ghee, seeds, fish)
          </p>
        </div>

        <div className="hp-card p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-slate-600 font-medium truncate">
              {activeAiLocation ? `${activeAiLocation} Food Cost` : `${region.shortLabel} Food Cost`}
            </span>
            <span className={`font-semibold shrink-0 ${budgetMet ? 'text-teal-700' : 'text-red-700'}`}>
              {budgetMet ? 'Within Budget' : 'Over Budget'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {formatCurrency(planned.costInr, profile.locationId)}
            </span>
            <span className="font-mono tabular-nums text-sm text-slate-500">
              / {formatCurrency(targets.dailyBudgetInr, profile.locationId)} cap ·{' '}
              {formatCurrency(eaten.costInr, profile.locationId)} eaten
            </span>
          </div>
          <p className="text-sm text-slate-500 font-mono tabular-nums">
            {planned.proteinG > 0
              ? `${formatCurrency((planned.costInr / planned.proteinG) * 100, profile.locationId)} per 100g protein`
              : '—'}
          </p>
        </div>
      </section>

      {/* Integrated Daily Hydration Strip */}
      {onAdjustHydration && (
        <section
          aria-label="Daily Hydration Tracker"
          className="hp-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="font-semibold text-slate-950">{selectedDay} Hydration</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-600 font-medium">
                  {hydrationGlasses} / {hydrationTarget} glasses ({hydrationLiters}L / {hydrationTargetLiters}L)
                </span>
              </div>
              <span
                className={`text-xs font-mono tabular-nums font-semibold whitespace-nowrap ${
                  hydrationGlasses >= hydrationTarget ? 'text-[#174d3b]' : 'text-slate-500'
                }`}
              >
                {hydrationGlasses >= hydrationTarget ? 'Goal Met' : `${hydrationPct}%`}
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 rounded-full transition-all duration-200"
                style={{ width: `${hydrationPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => onAdjustHydration(-1)}
              disabled={hydrationGlasses <= 0}
              aria-label={`Remove 1 glass of water for ${selectedDay}`}
              className="hp-btn-secondary lg:min-h-[36px] w-11 lg:w-9 px-0 shrink-0"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAdjustHydration(1)}
              aria-label={`Add 1 glass of water for ${selectedDay}`}
              className="hp-btn-secondary flex-1 sm:flex-none lg:min-h-[36px] px-3.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5 text-sky-600" />
              <span>+1 Glass (250ml)</span>
            </button>
          </div>
        </section>
      )}

      {/* Allergen Guardrail Notice (only appears if active schedule conflicts with user exclusions) */}
      {allergenConflictCount > 0 && onAdaptWeekAllergens && (
        <section
          role="region"
          aria-label="Allergen Guardrail Alert"
          className="bg-amber-50/80 border border-amber-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-amber-950">
              <span className="font-semibold">
                {allergenConflictCount} scheduled meal{allergenConflictCount === 1 ? '' : 's'} contain excluded allergens (
                {excludedAllergens.map((id) => allergenLabelsById[id] ?? id).join(', ')}).
              </span>{' '}
              <span className="text-amber-900">
                Swap them automatically to keep your week allergen-safe.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onAdaptWeekAllergens}
            className="px-4 py-2.5 min-h-[44px] lg:min-h-[38px] text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Adapt Week to Allergen-Safe
          </button>
        </section>
      )}

      {/* Progressive Disclosure: Nutrition Insights & Weekly Trends */}
      <section
        aria-label="Nutrition Insights and Weekly Progress"
        className="block space-y-4 pt-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Nutrition Insights & Weekly Progress
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Essential mineral targets, 7-day macro balance, and weekly adherence history
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowInsights((prev) => !prev)}
            aria-expanded={showInsights}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>{showInsights ? 'Hide Insights' : 'Show Insights'}</span>
            {showInsights ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>
        </div>

        {showInsights && (
          <div className="space-y-5">
            {/* Essential Minerals & Vitality Panel */}
            <div className="hp-card p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-900/[0.06]">
                <div>
                  <h4 className="font-display text-sm sm:text-base font-semibold text-slate-950">
                    Essential Minerals &amp; Vitality ({SEX_LABELS[sex]} · {ageGroup.id} yrs)
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{ageGuidance}</p>
                </div>
                <span className="text-[11px] font-medium text-slate-500 shrink-0">
                  Estimated dietary intake · Not lab-confirmed
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {microGauges.map((item) => {
                  const plannedPct = Math.min(100, Math.round((item.planned / item.target) * 100));
                  const consumedPct = Math.min(100, Math.round((item.consumed / item.target) * 100));
                  const statusText =
                    item.planned >= item.target
                      ? 'Target Met'
                      : item.planned >= item.target * 0.8
                        ? 'Near Target'
                        : 'Low';
                  const statusColor =
                    item.planned >= item.target
                      ? 'text-[#174d3b]'
                      : item.planned >= item.target * 0.8
                        ? 'text-amber-700'
                        : 'text-red-700';
                  const topSource = nutritionIntelligence.topContributors[item.key]?.[0];

                  return (
                    <div key={item.label} className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold text-slate-950">{item.label}</span>
                          <span className="block text-xs text-slate-500">{item.subtitle}</span>
                        </div>
                        <span className={`text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                          {statusText}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between text-xs font-mono tabular-nums">
                        <span className="font-semibold text-slate-950">
                          {item.consumed} {item.unit}
                        </span>
                        <span className="text-slate-500">
                          {item.planned} / {item.target} {item.unit}
                        </span>
                      </div>

                      <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="absolute inset-y-0 left-0 bg-slate-300 rounded-full"
                          style={{ width: `${plannedPct}%` }}
                        />
                        <div
                          className="absolute inset-y-0 left-0 bg-[#174d3b] rounded-full transition-all duration-200"
                          style={{ width: `${consumedPct}%` }}
                        />
                      </div>

                      {topSource && (
                        <div className="flex items-baseline justify-between gap-1.5 text-[11px] text-slate-500">
                          <span className="truncate">
                            Top: <span className="font-medium text-slate-700">{topSource.foodName}</span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                            {topSource.amount} {topSource.unit}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pure-Logic Nutrition Intelligence & Gap Advisor */}
              <div className="pt-4 border-t border-slate-900/[0.06] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <h5 className="font-display text-xs sm:text-sm font-semibold text-slate-950">
                    Whole-Food Gap Advisor ({selectedDay})
                  </h5>
                  <span className="text-[11px] text-slate-500">
                    Filtered for {profile.diet ?? 'non-veg'} diet
                    {excludedAllergens.length > 0 ? ' & excluded allergens' : ''} · Dietary estimate only
                  </span>
                </div>

                {nutritionIntelligence.gaps.length === 0 ? (
                  <p className="text-xs text-[#174d3b] font-medium">
                    All planned daily mineral, protein, and healthy fat baselines are within 95%+ of your estimated targets.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {nutritionIntelligence.gaps.map((gap) => (
                      <div
                        key={gap.key}
                        className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-900/[0.06] space-y-2"
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-950">{gap.label}</span>
                          <span className="font-mono tabular-nums text-amber-700 font-semibold">
                            −{gap.shortfall} {gap.unit} ({gap.planned}/{gap.target} {gap.unit})
                          </span>
                        </div>
                        <div className="space-y-1">
                          {gap.suggestions.slice(0, 2).map((sug) => (
                            <div
                              key={sug.foodId}
                              className="flex items-baseline justify-between gap-2 text-xs text-slate-600"
                            >
                              <span className="truncate">
                                Add <strong className="font-medium text-slate-900">{sug.foodName}</strong>
                              </span>
                              <span className="font-mono tabular-nums text-[#174d3b] font-medium whitespace-nowrap shrink-0">
                                +{sug.suggestedGrams}g (+{sug.contributionAmount} {sug.unit})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <Suspense fallback={<div className="skeleton h-64 w-full rounded-2xl" />}>
              {/* Weekly Macro Intake Trend Chart */}
              <WeeklyMacroTrendChart
                weekPlan={weekPlan}
                multipliers={multipliers}
                consumed={consumed}
                targets={targets}
                fatFloorGrams={fatFloorGrams}
                selectedDay={selectedDay}
                foodsById={foodsById}
                mealsById={mealsById}
              />

              {/* Weekly Adherence History Bar Chart */}
              <WeeklyAdherenceBarChart
                weekHistory={weekHistory}
                currentAdherencePct={consistency.adherencePct}
                currentLoggedMeals={consistency.loggedMealsCount}
                currentTotalMeals={consistency.totalMealsCount}
              />
            </Suspense>

            {/* WhatsApp & Shareable Plan Bar */}
            <SocialShareBar
              weekPlan={weekPlan}
              selectedDay={selectedDay}
              multipliers={multipliers}
              consumed={consumed}
              targets={targets}
              foodsById={foodsById}
              mealsById={mealsById}
            />
          </div>
        )}

        {onJumpToNextWeek && (
          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onJumpToNextWeek}
              className="hp-btn-secondary w-full sm:w-auto px-4 text-xs sm:text-sm"
            >
              <span>Next: Next Week Prep &amp; Items</span>
              <ArrowRight className="w-4 h-4 text-[#174d3b]" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
