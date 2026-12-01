import { useMemo } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Database,
  Globe2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  COUNTRY_MARKET_CONFIGS,
  mapLegacyLocationToCountry,
} from '../../../packages/domain/src/index';
import { getCountryRdiTargets } from '../../../packages/nutrition-engine/src/index';
import { WeeklyMacroTrendChart } from '../../components/WeeklyMacroTrendChart';
import type {
  ConsumedState,
  DayOfWeek,
  MacroTargets,
  MealTemplate,
  PortionMultipliers,
  UserProfile,
  WeekPlan,
  WholeFood,
} from '../../types/nutrition';
import { computeDayTotals } from '../../utils/nutrition';
import { analyzeDailyNutritionIntelligence } from '../../utils/nutritionIntelligence';

const WEEK_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface NutritionAnalyticsViewProps {
  profile: UserProfile;
  targets: MacroTargets;
  selectedDay: DayOfWeek;
  weekPlan: WeekPlan;
  multipliers: PortionMultipliers;
  consumed: ConsumedState;
  foodsById: Record<string, WholeFood>;
  mealsById: Record<string, MealTemplate>;
  isAiPlanActive: boolean;
  onJumpToSubscription: () => void;
}

export function NutritionAnalyticsView({
  profile,
  targets,
  selectedDay,
  weekPlan,
  multipliers,
  consumed,
  foodsById,
  mealsById,
  isAiPlanActive,
  onJumpToSubscription,
}: NutritionAnalyticsViewProps) {
  const countryCode = mapLegacyLocationToCountry(profile.locationId);
  const market = COUNTRY_MARKET_CONFIGS[countryCode];
  const rdi = getCountryRdiTargets(market.rdiStandard, profile.sex ?? 'neutral', profile.age);

  const dayTotals = useMemo(
    () =>
      computeDayTotals(
        weekPlan[selectedDay],
        multipliers[selectedDay],
        consumed[selectedDay],
        mealsById,
        foodsById
      ),
    [weekPlan, selectedDay, multipliers, consumed, mealsById, foodsById]
  );

  const intelligence = useMemo(
    () =>
      analyzeDailyNutritionIntelligence(
        weekPlan[selectedDay],
        multipliers[selectedDay],
        targets,
        profile,
        foodsById,
        mealsById
      ),
    [weekPlan, selectedDay, multipliers, targets, profile, foodsById, mealsById]
  );

  const weeklyStats = useMemo(() => {
    const totals = WEEK_DAYS.map((day) =>
      computeDayTotals(weekPlan[day], multipliers[day], consumed[day], mealsById, foodsById)
    );
    const avgCalories = Math.round(
      totals.reduce((sum, t) => sum + t.planned.calories, 0) / WEEK_DAYS.length
    );
    const avgProtein = Math.round(
      totals.reduce((sum, t) => sum + t.planned.proteinG, 0) / WEEK_DAYS.length
    );
    const avgFiber = Math.round(
      totals.reduce((sum, t) => sum + t.planned.fiberG, 0) / WEEK_DAYS.length
    );
    const verifiedFoodsCount = Object.values(foodsById).filter((f) => !f.id.startsWith('ai_')).length;
    const totalFoodsCount = Object.keys(foodsById).length;
    const verifiedPct =
      totalFoodsCount > 0 ? Math.round((verifiedFoodsCount / totalFoodsCount) * 100) : 100;

    return { avgCalories, avgProtein, avgFiber, verifiedPct };
  }, [weekPlan, multipliers, consumed, mealsById, foodsById]);

  const metricRows = [
    {
      label: 'Calories',
      value: dayTotals.planned.calories,
      target: targets.calories,
      unit: 'kcal',
      tone: 'progress-primary',
    },
    {
      label: 'Protein',
      value: dayTotals.planned.proteinG,
      target: targets.proteinG,
      unit: 'g',
      tone: 'progress-primary',
    },
    {
      label: 'Dietary Fiber',
      value: dayTotals.planned.fiberG,
      target: targets.fiberG,
      unit: 'g',
      tone: 'progress-success',
    },
    {
      label: 'Zinc',
      value: dayTotals.planned.zincMg,
      target: Math.max(targets.zincMg, rdi.zincMg),
      unit: 'mg',
      tone: 'progress-secondary',
    },
    {
      label: 'Magnesium',
      value: dayTotals.planned.magnesiumMg,
      target: Math.max(targets.magnesiumMg, rdi.magnesiumMg),
      unit: 'mg',
      tone: 'progress-secondary',
    },
    {
      label: 'Selenium',
      value: dayTotals.planned.seleniumMcg,
      target: Math.max(targets.seleniumMcg, rdi.seleniumMcg),
      unit: 'mcg',
      tone: 'progress-accent',
    },
    {
      label: 'Dietary Nitrates',
      value: dayTotals.planned.nitratesMg,
      target: Math.max(targets.nitratesMg, rdi.nitratesMg),
      unit: 'mg',
      tone: 'progress-info',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 sm:p-6 gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge badge-soft badge-primary badge-sm gap-1">
                  <BarChart3 className="w-3 h-3" />
                  Nutrition Intelligence
                </span>
                <span className="badge badge-soft badge-secondary badge-sm gap-1">
                  <Globe2 className="w-3 h-3" />
                  {market.name} · {market.rdiStandard}
                </span>
                <span className="badge badge-outline badge-sm gap-1">
                  <Database className="w-3 h-3" />
                  {weeklyStats.verifiedPct}% Verified Catalog
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-base-content">
                Macro, Micronutrient &amp; Regional RDI Adequacy
              </h2>
              <p className="text-sm text-base-content/70 max-w-2xl">
                Deterministic ingredient-level math anchored to {market.rdiStandard} reference standards for {selectedDay} and your 7-day baseline.
              </p>
            </div>

            <button
              type="button"
              onClick={onJumpToSubscription}
              className="btn btn-outline btn-sm min-h-[40px] self-start sm:self-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>90-Day History Tiers</span>
            </button>
          </div>

          <div className="stats stats-vertical sm:stats-horizontal bg-base-100 border border-base-content/10 rounded-xl w-full">
            <div className="stat py-3.5 px-4">
              <div className="stat-title text-xs">7-Day Avg Intake</div>
              <div className="stat-value text-xl sm:text-2xl tabular-nums text-primary">
                {weeklyStats.avgCalories} <span className="text-xs font-normal">kcal</span>
              </div>
              <div className="stat-desc text-xs">Target {targets.calories} kcal/day</div>
            </div>
            <div className="stat py-3.5 px-4">
              <div className="stat-title text-xs">7-Day Avg Protein</div>
              <div className="stat-value text-xl sm:text-2xl tabular-nums">
                {weeklyStats.avgProtein}g
              </div>
              <div className="stat-desc text-xs">Target {targets.proteinG}g/day</div>
            </div>
            <div className="stat py-3.5 px-4">
              <div className="stat-title text-xs">7-Day Avg Fiber</div>
              <div className="stat-value text-xl sm:text-2xl tabular-nums text-success">
                {weeklyStats.avgFiber}g
              </div>
              <div className="stat-desc text-xs">Target {targets.fiberG}g/day</div>
            </div>
            <div className="stat py-3.5 px-4">
              <div className="stat-title text-xs">Data Provenance</div>
              <div className="stat-value text-xl sm:text-2xl tabular-nums">
                {weeklyStats.verifiedPct}%
              </div>
              <div className="stat-desc text-xs">
                {isAiPlanActive ? 'Includes localized AI estimates' : 'Curated IFCT/USDA/UK dataset'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Adequacy Bars */}
        <section className="lg:col-span-5 card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                <span>{selectedDay} Adequacy vs {market.rdiStandard}</span>
              </h3>
              <span className="text-xs text-base-content/60 font-mono">Deterministic</span>
            </div>

            <div className="space-y-3.5">
              {metricRows.map((m) => {
                const pct = m.target > 0 ? Math.min(140, Math.round((m.value / m.target) * 100)) : 0;
                const bounded = Math.min(100, pct);
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-base-content">{m.label}</span>
                      <span className="font-mono tabular-nums text-base-content/75">
                        {Math.round(m.value * 10) / 10} / {m.target} {m.unit}{' '}
                        <span className="text-base-content/50">({pct}%)</span>
                      </span>
                    </div>
                    <progress
                      className={`progress ${m.tone} w-full h-2`}
                      value={bounded}
                      max={100}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Weekly Trend Chart + Top Contributors */}
        <section className="lg:col-span-7 space-y-6">
          <WeeklyMacroTrendChart
            weekPlan={weekPlan}
            multipliers={multipliers}
            consumed={consumed}
            mealsById={mealsById}
            foodsById={foodsById}
            targets={targets}
            fatFloorGrams={Math.round(profile.weightKg * 0.9)}
            selectedDay={selectedDay}
          />

          <div className="card bg-base-200 border border-base-content/10 shadow-xs">
            <div className="card-body p-5 space-y-3">
              <h3 className="font-display text-base font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
                <span>Actionable Micronutrient Gaps &amp; Contributors</span>
              </h3>
              {intelligence.gaps.length === 0 ? (
                <div className="alert alert-success alert-soft text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    All tracked core hormone &amp; metabolic micronutrients meet ≥95% of your target on {selectedDay}.
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {intelligence.gaps.map((gap) => {
                    const pct =
                      gap.target > 0 ? Math.round((gap.planned / gap.target) * 100) : 100;
                    return (
                      <div
                        key={gap.key}
                        className="rounded-xl border border-base-content/10 bg-base-100 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-base-content">
                            {gap.label} ({pct}% met)
                          </span>
                          <span className="badge badge-warning badge-soft badge-xs">
                            Gap: {gap.shortfall} {gap.unit}
                          </span>
                        </div>
                        {gap.suggestions.length > 0 && (
                          <p className="text-xs text-base-content/70 leading-relaxed">
                            Add local source: <strong>{gap.suggestions[0].foodName}</strong>{' '}
                            <span className="text-base-content/50">
                              (~{gap.suggestions[0].suggestedGrams}g adds {gap.suggestions[0].contributionAmount} {gap.suggestions[0].unit})
                            </span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
