import { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { MEAL_LIBRARY } from '../data/hyderabadMeals';
import { REGIONS } from '../data/regions';
import type {
  AllergenId,
  BiologicalSex,
  DayOfWeek,
  DietPreference,
  LocationId,
  MealDifficulty,
  MealSlot,
  MealTemplate,
  WholeFood,
} from '../types/nutrition';
import {
  ALLERGEN_OPTIONS,
  computeMealNutrition,
  formatCurrency,
  getInclusivePathwayLabel,
  getMealAllergens,
  getMealDifficulty,
  isMealCompatibleWithDiet,
  isMealSafeForAllergens,
  matchesDifficultyFilter,
  MEAL_DIFFICULTIES,
} from '../utils/nutrition';
import { ModalShell } from './ui/ModalShell';
import { SegmentedControl } from './ui/SegmentedControl';

interface MealSwapModalProps {
  isOpen: boolean;
  day: DayOfWeek;
  slot: MealSlot;
  currentMealId: string;
  portionMultiplier: number;
  locationId: LocationId;
  diet?: DietPreference;
  sex?: BiologicalSex;
  excludedAllergens?: AllergenId[];
  foodsById: Record<string, WholeFood>;
  mealLibrary?: MealTemplate[];
  onSelectMeal: (mealId: string) => void;
  onClose: () => void;
}

const SLOT_TITLES: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snack: 'Pre-Training Snack',
  dinner: 'Dinner',
};

const DIFFICULTY_TEXT_STYLE: Record<MealDifficulty, string> = {
  Easy: 'text-teal-700 font-semibold',
  Moderate: 'text-amber-700 font-semibold',
  Pro: 'text-indigo-700 font-semibold',
};

export function MealSwapModal({
  isOpen,
  day,
  slot,
  currentMealId,
  portionMultiplier,
  locationId,
  diet = 'non-veg',
  sex = 'neutral',
  excludedAllergens = [],
  foodsById,
  mealLibrary = MEAL_LIBRARY,
  onSelectMeal,
  onClose,
}: MealSwapModalProps) {
  const [showAllDiets, setShowAllDiets] = useState(false);
  const [difficultyFilter, setDifficultyFilter] = useState<MealDifficulty | 'all'>('all');

  useEffect(() => {
    if (!isOpen) return;
    setShowAllDiets(false);
    setDifficultyFilter('all');
  }, [isOpen]);

  const region = REGIONS[locationId] ?? REGIONS.hyderabad;
  const allergenLabelsById = Object.fromEntries(ALLERGEN_OPTIONS.map((o) => [o.id, o.label]));
  const allSlotMeals: MealTemplate[] = mealLibrary.filter((m) => m.slot === slot);
  const dietAlternatives: MealTemplate[] = showAllDiets
    ? allSlotMeals
    : allSlotMeals.filter(
        (m) =>
          (m.id.startsWith('ai_meal_') || isMealCompatibleWithDiet(m, diet)) &&
          isMealSafeForAllergens(m, excludedAllergens, foodsById)
      );
  const alternatives: MealTemplate[] = dietAlternatives.filter((m) =>
    matchesDifficultyFilter(m, difficultyFilter)
  );
  const currentMeal = allSlotMeals.find((m) => m.id === currentMealId);
  const currentStats = currentMeal
    ? computeMealNutrition(currentMeal, portionMultiplier, foodsById)
    : null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Swap Whole-Food Meal"
      subtitle={`${day} · ${SLOT_TITLES[slot]} · Portion ${portionMultiplier}× · ${region.shortLabel}`}
      titleId="swap-modal-title"
      maxWidthClass="sm:max-w-2xl"
      headerRight={
        (diet !== 'non-veg' || excludedAllergens.length > 0) ? (
          <button
            type="button"
            onClick={() => setShowAllDiets((prev) => !prev)}
            className="hp-btn-secondary px-3 text-xs"
          >
            {showAllDiets ? 'Apply filters' : 'Show all'}
          </button>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50/70 border-b border-slate-900/[0.06] sticky top-0 z-10">
        <span className="text-xs text-slate-500 font-medium">
          Filter by difficulty ({alternatives.length} option{alternatives.length === 1 ? '' : 's'})
        </span>
        <SegmentedControl
          label="Filter swap options by difficulty"
          value={difficultyFilter}
          onChange={setDifficultyFilter}
          size="sm"
          options={(['all', ...MEAL_DIFFICULTIES] as const).map((level) => ({
            value: level,
            label: level === 'all' ? 'All' : level,
          }))}
        />
      </div>

      <div className="divide-y divide-slate-900/[0.06]">
        {alternatives.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No {difficultyFilter} {SLOT_TITLES[slot].toLowerCase()} options match the current filter.
            </p>
            <button
              type="button"
              onClick={() => setDifficultyFilter('all')}
              className="hp-btn-soft text-xs"
            >
              Show All Difficulties
            </button>
          </div>
        ) : (
          alternatives.map((meal) => {
            const stats = computeMealNutrition(meal, portionMultiplier, foodsById);
            const difficulty = getMealDifficulty(meal);
            const isCurrent = meal.id === currentMealId;
            const costDelta = currentStats
              ? Math.round((stats.costInr - currentStats.costInr) * 100) / 100
              : 0;
            const proteinDelta = currentStats
              ? Math.round((stats.proteinG - currentStats.proteinG) * 10) / 10
              : 0;

            return (
              <div
                key={meal.id}
                className={`p-5 transition-colors ${isCurrent ? 'bg-slate-50/80' : 'hover:bg-slate-50/50'}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className={DIFFICULTY_TEXT_STYLE[difficulty]}>{difficulty}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{meal.prepTimeMinutes} min</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span>{getInclusivePathwayLabel(meal.focusTag, sex)}</span>
                      {meal.batchFriendly && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span>Batch-friendly</span>
                        </>
                      )}
                      {getMealAllergens(meal, foodsById).length > 0 && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            {getMealAllergens(meal, foodsById)
                              .map((a) => allergenLabelsById[a] ?? a)
                              .join(', ')}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-sm sm:text-base font-semibold text-slate-950">
                      {meal.name}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                      {meal.hormonalBenefit}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs font-mono tabular-nums text-slate-600">
                      <span>{stats.calories} kcal</span>
                      <span>{stats.proteinG}g P</span>
                      <span>{stats.carbsG}g C</span>
                      <span>{stats.fatG}g F</span>
                      <span>Zn {stats.zincMg}mg</span>
                      <span>NO3 {stats.nitratesMg}mg</span>
                      <span className="font-semibold text-slate-950">
                        {formatCurrency(stats.costInr, locationId)}
                      </span>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    {!isCurrent && currentStats && (
                      <div className="text-xs font-mono tabular-nums text-slate-500 text-right">
                        <span className={proteinDelta >= 0 ? 'text-[#174d3b]' : 'text-amber-700'}>
                          {proteinDelta >= 0 ? `+${proteinDelta}` : proteinDelta}g P
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className={costDelta <= 0 ? 'text-[#174d3b]' : 'text-amber-700'}>
                          {costDelta >= 0
                            ? `+${formatCurrency(costDelta, locationId)}`
                            : `-${formatCurrency(Math.abs(costDelta), locationId)}`}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectMeal(meal.id);
                        onClose();
                      }}
                      disabled={isCurrent}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        isCurrent
                          ? 'bg-slate-100 text-slate-500 cursor-default'
                          : 'bg-[#174d3b] text-white hover:bg-[#113b2d]'
                      }`}
                    >
                      {isCurrent ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Selected</span>
                        </>
                      ) : (
                        <>
                          <span>Use Meal</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
