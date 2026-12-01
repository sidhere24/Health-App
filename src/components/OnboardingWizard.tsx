import { useMemo, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { REGIONS } from '../data/regions';
import type {
  ActivityLevel,
  BiologicalSex,
  DietPreference,
  GoalMode,
  LocationId,
  UserProfile,
} from '../types/nutrition';

interface OnboardingWizardProps {
  profile: UserProfile;
  onApplyOnboarding: (next: {
    sex: BiologicalSex;
    age: number;
    weightKg: number;
    heightCm: number;
    locationId: LocationId;
    diet: DietPreference;
    goal: GoalMode;
    activity: ActivityLevel;
    dailyBudgetInr: number;
  }) => void;
  onSkip: () => void;
}

const SEX_OPTIONS: Array<{ id: BiologicalSex; label: string }> = [
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
  { id: 'neutral', label: 'Neutral' },
];

const GOAL_OPTIONS: Array<{ id: GoalMode; label: string }> = [
  { id: 'recomp', label: 'Hormonal Recomp' },
  { id: 'fat-loss', label: 'Lean Fat Loss' },
  { id: 'lean-gain', label: 'Lean Mass Gain' },
];

const DIET_OPTIONS: Array<{ id: DietPreference; label: string }> = [
  { id: 'non-veg', label: 'Non-Veg (All)' },
  { id: 'eggetarian', label: 'Eggetarian' },
  { id: 'vegetarian', label: 'Vegetarian' },
];

const ACTIVITY_OPTIONS: Array<{ id: ActivityLevel; label: string }> = [
  { id: 'moderate', label: 'Moderate (3d/wk)' },
  { id: 'active', label: 'Active (4–5d/wk)' },
  { id: 'athlete', label: 'High Volume (6d/wk)' },
];

const STEPS = [
  { title: 'Your zone & budget' },
  { title: 'Physiology & body basics' },
  { title: 'Goals & preferences' },
];

export function OnboardingWizard({
  profile,
  onApplyOnboarding,
  onSkip,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [locationId, setLocationId] = useState<LocationId>(profile.locationId);
  const [sex, setSex] = useState<BiologicalSex>(profile.sex ?? 'male');
  const [age, setAge] = useState(profile.age);
  const [weightKg, setWeightKg] = useState(profile.weightKg);
  const [heightCm, setHeightCm] = useState(profile.heightCm);
  const [goal, setGoal] = useState<GoalMode>(profile.goal);
  const [diet, setDiet] = useState<DietPreference>(profile.diet ?? 'non-veg');
  const [activity, setActivity] = useState<ActivityLevel>(profile.activity);
  const [budget, setBudget] = useState(profile.dailyBudgetInr);

  const region = useMemo(
    () => REGIONS[locationId] ?? REGIONS.hyderabad,
    [locationId]
  );

  const handleLocationSelect = (nextLocationId: LocationId) => {
    setLocationId(nextLocationId);
    const nextRegion = REGIONS[nextLocationId];
    if (nextRegion) {
      setBudget(nextRegion.defaultDailyBudget);
    }
  };

  const numField = (
    label: string,
    value: number,
    onChange: (v: number) => void,
    min: number,
    max: number,
    stepNum = 1
  ) => (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1.5">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={stepNum}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className="w-full px-3 py-2 min-h-[44px] text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
      />
    </label>
  );

  const stepBody =
    step === 0 ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="wizard-step-0">
        <label className="block">
          <span className="block text-xs font-medium text-slate-700 mb-1.5">City / Local Markets</span>
          <select
            value={locationId}
            onChange={(e) => handleLocationSelect(e.target.value as LocationId)}
            className="w-full px-3 py-2 min-h-[44px] text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          >
            {Object.values(REGIONS).map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.label}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Daily Budget</span>
          <div className="flex items-center gap-3 min-h-[44px] px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold">
            <input
              type="range"
              min={region.minBudget}
              max={region.maxBudget}
              step={region.budgetStep}
              value={budget}
              aria-label="Daily Budget"
              onChange={(e) => setBudget(Number(e.target.value))}
              className="flex-1 accent-teal-700 cursor-pointer"
            />
            <span className="font-mono tabular-nums text-slate-900 whitespace-nowrap">
              {region.currencySymbol}
              {budget}/day
            </span>
          </div>
        </div>
      </div>
    ) : step === 1 ? (
      <div className="space-y-4" data-testid="wizard-step-1">
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Physiology</span>
          <div
            role="group"
            aria-label="Choose physiology for onboarding"
            className="grid grid-cols-3 p-0.5 bg-slate-100 border border-slate-200 rounded-lg min-h-[44px] max-w-md"
          >
            {SEX_OPTIONS.map((opt) => {
              const active = sex === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSex(opt.id)}
                  className={`text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {numField('Age (yrs)', age, setAge, 18, 85, 1)}
          {numField('Weight (kg)', weightKg, setWeightKg, 45, 160, 0.5)}
          {numField('Height (cm)', heightCm, setHeightCm, 140, 220, 1)}
        </div>
      </div>
    ) : step === 2 ? (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="wizard-step-2">
        <label className="block">
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Optimization Goal</span>
          <select
            value={goal}
            onChange={(e) => setGoal(e.target.value as GoalMode)}
            className="w-full px-3 py-2 min-h-[44px] text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          >
            {GOAL_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Dietary Preference</span>
          <select
            value={diet}
            onChange={(e) => setDiet(e.target.value as DietPreference)}
            className="w-full px-3 py-2 min-h-[44px] text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          >
            {DIET_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Training Output</span>
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value as ActivityLevel)}
            className="w-full px-3 py-2 min-h-[44px] text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          >
            {ACTIVITY_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    ) : null;

  return (
    <section
      aria-label="First-run personalization wizard"
      role="group"
      className="bg-white border border-teal-200/90 rounded-xl divide-y divide-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="px-4 sm:px-5 py-4 sm:py-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
              <Sparkles className="w-3.5 h-3.5 text-teal-700" />
              <span>
                Step {step + 1} of {STEPS.length} · {STEPS[step]?.title}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Personalize daily calories, essential minerals, and affordable local market pricing.
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Dismiss personalization wizard"
            className="p-2 -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {stepBody}
      </div>

      <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSkip}
          className="px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
        >
          Skip for now
        </button>
        <div className="flex gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="px-4 py-2 min-h-[44px] text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onApplyOnboarding({
                  sex,
                  age: Math.round(age),
                  weightKg: Math.round(weightKg * 10) / 10,
                  heightCm: Math.round(heightCm),
                  locationId,
                  diet,
                  goal,
                  activity,
                  dailyBudgetInr: budget,
                })
              }
              className="px-4 py-2 min-h-[44px] text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              Apply & Scale My Plan
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
