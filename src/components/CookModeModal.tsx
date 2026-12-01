import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ChefHat } from 'lucide-react';
import type { DayOfWeek, MealSlot, MealTemplate, WholeFood } from '../types/nutrition';
import { computeMealNutrition, getMealDifficulty } from '../utils/nutrition';
import { ModalShell } from './ui/ModalShell';

interface CookModeModalProps {
  isOpen: boolean;
  day: DayOfWeek;
  slot: MealSlot;
  meal: MealTemplate;
  portionMultiplier: number;
  isConsumed: boolean;
  foodsById: Record<string, WholeFood>;
  onMarkConsumed: () => void;
  onClose: () => void;
}

const SLOT_TITLES: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snack: 'Pre-Training Snack',
  dinner: 'Dinner',
};

export function CookModeModal({
  isOpen,
  day,
  slot,
  meal,
  portionMultiplier,
  isConsumed,
  foodsById,
  onMarkConsumed,
  onClose,
}: CookModeModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    setStepIndex(0);
    setCheckedIngredients({});
  }, [isOpen, meal.id]);

  const summary = computeMealNutrition(meal, portionMultiplier, foodsById);
  const difficulty = getMealDifficulty(meal);
  const totalSteps = 1 + meal.prepSteps.length;
  const isFinalStep = stepIndex === totalSteps - 1;
  const progressPct = Math.round(((stepIndex + 1) / totalSteps) * 100);

  const handleFinish = () => {
    if (!isConsumed) {
      onMarkConsumed();
    }
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={meal.name}
      subtitle={`Cook Mode · ${day} ${SLOT_TITLES[slot]} · ${difficulty} · ${meal.prepTimeMinutes}m`}
      titleId="cook-mode-title"
      icon={<ChefHat className="w-3.5 h-3.5 text-[#174d3b] shrink-0" />}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            className="hp-btn-secondary px-4"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          {!isFinalStep ? (
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))}
              className="hp-btn-primary flex-1"
            >
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="hp-btn-primary flex-1"
            >
              <Check className="w-4 h-4" />
              <span>{isConsumed ? 'Done Cooking' : 'Done & Mark Eaten'}</span>
            </button>
          )}
        </div>
      }
    >
      {/* Step Progress Strip */}
      <div className="px-5 pt-3 pb-2.5 bg-slate-50/70 border-b border-slate-900/[0.06] space-y-2 sticky top-0 z-10">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-semibold text-slate-800">
            {stepIndex === 0
              ? 'Step 1: Gather & Weigh Ingredients'
              : `Step ${stepIndex + 1} of ${totalSteps}: Cooking Instruction`}
          </span>
          <span className="font-mono tabular-nums text-slate-600 shrink-0">
            {summary.calories} kcal · {summary.proteinG}g P ({portionMultiplier}×)
          </span>
        </div>
        <div className="h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#174d3b] rounded-full transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Focused Single-Screen Step Content */}
      <div className="px-5 py-5">
        {stepIndex === 0 ? (
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm text-slate-500 mb-3">
              Tap each ingredient as you prep it on your counter ({portionMultiplier}× portion).
            </p>
            <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl overflow-hidden">
              {meal.ingredients.map((ing) => {
                const food = foodsById[ing.foodId];
                const grams = Math.round(ing.grams * portionMultiplier);
                const checked = Boolean(checkedIngredients[ing.foodId]);
                return (
                  <button
                    key={ing.foodId}
                    type="button"
                    onClick={() =>
                      setCheckedIngredients((prev) => ({
                        ...prev,
                        [ing.foodId]: !prev[ing.foodId],
                      }))
                    }
                    className={`w-full text-left px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 transition-colors ${
                      checked
                        ? 'bg-slate-50/80 text-slate-400'
                        : 'bg-white text-slate-950 hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#174d3b] border-[#174d3b] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`block text-sm font-medium ${
                            checked ? 'line-through text-slate-400' : 'text-slate-950'
                          }`}
                        >
                          {food ? food.name : ing.foodId}
                        </span>
                        {ing.prepNote && (
                          <span className="block text-xs text-slate-500 truncate">
                            {ing.prepNote}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-950 shrink-0">
                      {grams}g
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="py-4 space-y-4">
            <div className="text-xs font-mono tabular-nums text-[#174d3b] font-semibold">
              Instruction {stepIndex} of {meal.prepSteps.length}
            </div>
            <p className="text-lg sm:text-xl font-medium text-slate-950 leading-relaxed">
              {meal.prepSteps[stepIndex - 1]}
            </p>
            {isFinalStep && (
              <div className="pt-3 border-t border-slate-900/[0.06] text-xs sm:text-sm text-slate-600 leading-relaxed">
                <strong className="text-slate-800">Why this meal works: </strong>
                {meal.hormonalBenefit}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
