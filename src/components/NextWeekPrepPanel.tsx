import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
  Users,
} from 'lucide-react';
import { DAYS_OF_WEEK, MEAL_SLOTS } from '../data/hyderabadMeals';
import { REGIONS } from '../data/regions';
import type {
  DayOfWeek,
  LocationId,
  MealSlot,
  MealTemplate,
  NextWeekStrategy,
  PortionMultipliers,
  WeekPlan,
  WholeFood,
} from '../types/nutrition';
import { computeNextWeekPrepBrief, formatNextWeekPrepBriefText } from '../utils/nextWeek';
import { formatCurrency, getMealDifficulty, MEALS_BY_ID } from '../utils/nutrition';

interface NextWeekPrepPanelProps {
  nextWeekPlan: WeekPlan;
  multipliers: PortionMultipliers;
  locationId: LocationId;
  householdServings: number;
  pantryChecked: Record<string, boolean>;
  nextWeekPrepDone: Record<string, boolean>;
  foodsById: Record<string, WholeFood>;
  mealsById?: Record<string, MealTemplate>;
  onChangeHouseholdServings: (servings: number) => void;
  onGenerateNextWeek: (strategy: NextWeekStrategy) => void;
  onOpenSwapNextWeekMeal: (day: DayOfWeek, slot: MealSlot) => void;
  onToggleNextWeekPrepTask: (taskId: string) => void;
  onPromoteNextWeek: () => void;
  onJumpToGrocery: () => void;
  onNotify?: (message: string) => void;
}

type NextWeekSubView = 'menu' | 'items' | 'prep';

export function NextWeekPrepPanel({
  nextWeekPlan,
  multipliers,
  locationId,
  householdServings,
  pantryChecked,
  nextWeekPrepDone,
  foodsById,
  mealsById = MEALS_BY_ID,
  onChangeHouseholdServings,
  onGenerateNextWeek,
  onOpenSwapNextWeekMeal,
  onToggleNextWeekPrepTask,
  onPromoteNextWeek,
  onJumpToGrocery,
  onNotify,
}: NextWeekPrepPanelProps) {
  const [subView, setSubView] = useState<NextWeekSubView>('menu');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [itemFilter, setItemFilter] = useState<'to_buy' | 'all'>('to_buy');
  const [copied, setCopied] = useState(false);

  const region = REGIONS[locationId] ?? REGIONS.hyderabad;
  const servings = Math.max(1, Math.min(6, Math.round(householdServings || 1)));
  const activeDay = DAYS_OF_WEEK[selectedDayIdx] ?? 'Mon';

  const brief = useMemo(
    () =>
      computeNextWeekPrepBrief(
        nextWeekPlan,
        multipliers,
        pantryChecked,
        mealsById,
        foodsById,
        servings
      ),
    [nextWeekPlan, multipliers, pantryChecked, mealsById, foodsById, servings]
  );

  const handleCopyNextWeekBrief = async () => {
    const text = formatNextWeekPrepBriefText(brief, locationId, servings);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      onNotify?.(`Copied next week items & Sunday prep checklist (${servings} ${servings === 1 ? 'person' : 'people'})`);
    } else {
      onNotify?.('Unable to copy automatically — switch to Grocery List to print or export CSV');
    }
  };

  const displayedItems =
    itemFilter === 'to_buy'
      ? brief.toBuyItems
      : [...brief.toBuyItems, ...brief.alreadyStockedItems];

  const completedPrepCount = brief.prepTasks.filter((t) => nextWeekPrepDone[t.id]).length;

  return (
    <section aria-label="Next Week Meal Prep and Required Items" className="space-y-5">
      {/* Compact Header & Strategy Actions */}
      <div className="hp-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Upcoming 7-Day Plan · {servings} {servings === 1 ? 'person' : 'people'} ·{' '}
              {brief.sharedStaplesCount}/{brief.totalItemsCount} shared staples (
              {brief.ingredientReusePct}% low-waste reuse)
            </p>
            <h3 className="font-display text-lg sm:text-xl font-semibold text-slate-950 mt-0.5 text-balance">
              Next Week Meal Prep & Items Required
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onGenerateNextWeek('rotate')}
              className="hp-btn-secondary px-3 text-xs lg:min-h-[36px]"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#0d6e66]" />
              <span>Rotate Fresh Variety</span>
            </button>
            <button
              type="button"
              onClick={() => onGenerateNextWeek('easy')}
              className="hp-btn-secondary px-3 text-xs lg:min-h-[36px]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0d6e66]" />
              <span>Quick & Easy</span>
            </button>
            <button
              type="button"
              onClick={onPromoteNextWeek}
              className="hp-btn-primary px-3.5 text-xs lg:min-h-[36px]"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Start Next Week Now</span>
            </button>
          </div>
        </div>

        {/* Focused 3-Screen Segmented Switcher (Zero Long Scroll!) */}
        <div
          role="tablist"
          aria-label="Next week prep sections"
          className="grid grid-cols-3 p-1 bg-slate-200/60 border border-slate-900/[0.06] rounded-[11px] gap-1"
        >
          {[
            { id: 'menu' as const, label: 'Menu (7d)' },
            { id: 'items' as const, label: `Items (${brief.toBuyItems.length})` },
            { id: 'prep' as const, label: `Prep (${completedPrepCount}/${brief.prepTasks.length})` },
          ].map((tab) => {
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubView(tab.id)}
                className={`py-2 px-2 min-h-[40px] lg:min-h-[34px] text-xs sm:text-[13px] rounded-[8px] transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
                    : 'text-slate-600 font-medium hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-Screen 1: Next Week Menu (Day-by-Day Stepper on Mobile, Clean Grid on Desktop) */}
      {subView === 'menu' && (
        <div className="hp-card p-5 space-y-4">
          {/* Mobile & Tablet Compact Day Stepper */}
          <div className="lg:hidden space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous day in next week"
                onClick={() =>
                  setSelectedDayIdx((prev) => (prev - 1 + DAYS_OF_WEEK.length) % DAYS_OF_WEEK.length)
                }
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-900/[0.09] text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 overflow-x-auto">
                {DAYS_OF_WEEK.map((day, idx) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`px-2.5 py-1.5 min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      idx === selectedDayIdx
                        ? 'bg-[#0d6e66] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Next day in next week"
                onClick={() => setSelectedDayIdx((prev) => (prev + 1) % DAYS_OF_WEEK.length)}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-900/[0.09] text-slate-700 hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl overflow-hidden">
              {MEAL_SLOTS.map(({ id: slot, label, timeWindow }) => {
                const meal = mealsById[nextWeekPlan[activeDay][slot]];
                if (!meal) return null;
                return (
                  <div
                    key={slot}
                    className="p-3.5 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">{label}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">{timeWindow}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#0d6e66] font-medium">
                          {getMealDifficulty(meal)}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-950 mt-0.5 leading-snug">
                        {meal.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSwapNextWeekMeal(activeDay, slot)}
                      aria-label={`Swap next week ${activeDay} ${label}`}
                      className="hp-btn-secondary px-3 text-xs min-h-[38px] shrink-0"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                      <span>Swap</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop 7-Day Matrix */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-900/[0.06] text-[11px] uppercase tracking-[0.04em] font-semibold text-slate-500">
                  <th className="py-2.5 px-3 w-16">Day</th>
                  <th className="py-2.5 px-3">Breakfast</th>
                  <th className="py-2.5 px-3">Lunch</th>
                  <th className="py-2.5 px-3">Snack</th>
                  <th className="py-2.5 px-3">Dinner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.06] text-xs">
                {DAYS_OF_WEEK.map((day) => (
                  <tr key={day} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-3 font-display font-semibold text-slate-950">{day}</td>
                    {(['breakfast', 'lunch', 'snack', 'dinner'] as MealSlot[]).map((slot) => {
                      const meal = mealsById[nextWeekPlan[day][slot]];
                      return (
                        <td key={slot} className="py-3 px-3 align-top">
                          <button
                            type="button"
                            onClick={() => onOpenSwapNextWeekMeal(day, slot)}
                            className="text-left group w-full"
                          >
                            <span className="block font-medium text-slate-900 group-hover:text-[#0d6e66] transition-colors leading-snug">
                              {meal ? meal.name : '—'}
                            </span>
                            {meal && (
                              <span className="block text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                                {getMealDifficulty(meal)} · {meal.prepTimeMinutes}m
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Jump to Next Screen CTA */}
          <div className="pt-3 border-t border-slate-900/[0.06] flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Est. next week: {formatCurrency(brief.totalEstimatedCost, locationId)} total
            </span>
            <button
              type="button"
              onClick={() => setSubView('items')}
              className="hp-btn-soft px-4 text-xs sm:text-[13px] lg:min-h-[38px]"
            >
              <span>Next: Items Required ({brief.toBuyItems.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Sub-Screen 2: Items Required for Next Week */}
      {subView === 'items' && (
        <div className="hp-card p-5 space-y-4">
          {/* Unified Hairline Metric Strip (Zero nested cards-within-cards) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-900/[0.06] bg-slate-50/70 rounded-xl border border-slate-900/[0.06]">
            <div className="p-3.5">
              <span className="block text-[11px] font-medium text-slate-500">To Buy Next Week</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-slate-950 block mt-0.5">
                {formatCurrency(brief.toBuyCost, locationId)}
              </span>
              <span className="block text-[11px] text-slate-500 font-mono tabular-nums">
                {brief.toBuyItems.length} items needed
              </span>
            </div>
            <div className="p-3.5">
              <span className="block text-[11px] font-medium text-slate-500">Already Stocked</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-[#0d6e66] block mt-0.5">
                {brief.alreadyStockedItems.length}
              </span>
              <span className="block text-[11px] text-slate-500">From your pantry</span>
            </div>
            <div className="p-3.5">
              <span className="block text-[11px] font-medium text-slate-500">Low-Waste Reuse</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-slate-950 block mt-0.5">
                {brief.ingredientReusePct}%
              </span>
              <span className="block text-[11px] text-slate-500">
                {brief.sharedStaplesCount} staples in 3+ meals
              </span>
            </div>
            <div className="p-3.5 flex flex-col justify-between">
              <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Users className="w-3.5 h-3.5 text-[#0d6e66]" />
                <span>Servings</span>
              </span>
              <div className="inline-flex items-center justify-between bg-white border border-slate-900/[0.09] rounded-lg p-0.5 mt-1.5">
                <button
                  type="button"
                  aria-label="Decrease next week servings"
                  disabled={servings <= 1}
                  onClick={() => onChangeHouseholdServings(Math.max(1, servings - 1))}
                  className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-md disabled:opacity-40"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono tabular-nums text-sm font-semibold text-slate-950">
                  {servings}
                </span>
                <button
                  type="button"
                  aria-label="Increase next week servings"
                  disabled={servings >= 6}
                  onClick={() => onChangeHouseholdServings(Math.min(6, servings + 1))}
                  className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-md disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filter next week items"
              className="inline-flex items-center p-0.5 bg-slate-200/60 border border-slate-900/[0.06] rounded-[10px] gap-0.5"
            >
              <button
                type="button"
                aria-pressed={itemFilter === 'to_buy'}
                onClick={() => setItemFilter('to_buy')}
                className={`px-3 py-1.5 min-h-[36px] lg:min-h-[32px] text-xs rounded-[8px] transition-all duration-150 whitespace-nowrap ${
                  itemFilter === 'to_buy'
                    ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
                    : 'text-slate-600 font-medium hover:text-slate-950'
                }`}
              >
                Need to Buy ({brief.toBuyItems.length})
              </button>
              <button
                type="button"
                aria-pressed={itemFilter === 'all'}
                onClick={() => setItemFilter('all')}
                className={`px-3 py-1.5 min-h-[36px] lg:min-h-[32px] text-xs rounded-[8px] transition-all duration-150 whitespace-nowrap ${
                  itemFilter === 'all'
                    ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
                    : 'text-slate-600 font-medium hover:text-slate-950'
                }`}
              >
                All Required ({brief.totalItemsCount})
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyNextWeekBrief}
              className="hp-btn-primary px-3.5 text-xs lg:min-h-[36px]"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied Next Week List' : 'Copy Next Week List'}</span>
            </button>
          </div>

          {displayedItems.length === 0 ? (
            <p className="text-sm text-slate-600 py-4 text-center">
              All items for next week are already checked in your kitchen pantry.
            </p>
          ) : (
            <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl max-h-[360px] overflow-y-auto">
              {displayedItems.map((item) => {
                const isStocked = Boolean(pantryChecked[item.food.id]);
                return (
                  <div
                    key={item.food.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-950 truncate">
                        {item.food.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {region.marketChannelLabels[item.food.marketChannel]}
                        {isStocked ? ' · Already in pantry' : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-xs font-mono tabular-nums font-semibold text-slate-950">
                        {item.practicalQuantityLabel}
                      </span>
                      <span className="block text-xs font-mono tabular-nums text-slate-500">
                        {formatCurrency(item.totalCostInr, locationId)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t border-slate-900/[0.06] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSubView('menu')}
              className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-950 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Menu</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('prep')}
              className="hp-btn-soft px-4 text-xs sm:text-[13px] lg:min-h-[38px]"
            >
              <span>Next: Sunday Prep ({brief.prepTasks.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Sub-Screen 3: Automated Sunday Batch Prep Checklist */}
      {subView === 'prep' && (
        <div className="hp-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-base font-semibold text-slate-950">
                Sunday Batch Prep Blueprint (Next Week)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-built from next week’s ingredients so weekday meals take under 10 minutes.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#0d6e66] font-semibold whitespace-nowrap">
              {completedPrepCount}/{brief.prepTasks.length} done
            </span>
          </div>

          <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl overflow-hidden">
            {brief.prepTasks.map((task) => {
              const done = Boolean(nextWeekPrepDone[task.id]);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onToggleNextWeekPrepTask(task.id)}
                  className={`w-full text-left p-4 min-h-[60px] flex items-start gap-3 transition-colors ${
                    done ? 'bg-slate-50/70' : 'bg-white hover:bg-slate-50/50'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-[#0d6e66] border-[#0d6e66] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-medium ${
                          done ? 'line-through text-slate-400' : 'text-slate-950'
                        }`}
                      >
                        {task.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                        ~{task.estimatedMinutes}m
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{task.detail}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-900/[0.06] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSubView('items')}
              className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-950 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Items</span>
            </button>
            <button
              type="button"
              onClick={onJumpToGrocery}
              className="hp-btn-primary px-4 text-xs sm:text-[13px] lg:min-h-[38px]"
            >
              <ShoppingBasket className="w-4 h-4" />
              <span>Open Full Grocery Store List</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
