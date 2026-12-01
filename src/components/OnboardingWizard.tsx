import { useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { REGIONS } from '../data/regions';
import type {
  ActivityLevel,
  BiologicalSex,
  DietPreference,
  GoalMode,
  LocationId,
  UserProfile,
} from '../types/nutrition';
import { SegmentedControl } from './ui/SegmentedControl';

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

const SEX_OPTIONS: Array<{ value: BiologicalSex; label: string }> = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'neutral', label: 'Neutral' },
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
  { title: 'Zone & budget' },
  { title: 'Body basics' },
  { title: 'Goals & diet' },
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
        className="hp-input font-mono tabular-nums text-sm"
      />
    </label>
  );

  const stepBody =
    step === 0 ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 hp-animate-fade" data-testid="wizard-step-0">
        <label className="block">
          <span className="block text-xs font-medium text-slate-700 mb-1.5">City / Local Markets</span>
          <select
            value={locationId}
            onChange={(e) => handleLocationSelect(e.target.value as LocationId)}
            className="hp-input text-sm"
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
          <div className="flex items-center gap-3 min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold">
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
      <div className="space-y-4 hp-animate-fade" data-testid="wizard-step-1">
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Physiology</span>
          <div className="max-w-md">
            <SegmentedControl
              label="Choose physiology for onboarding"
              value={sex}
              options={SEX_OPTIONS}
              onChange={setSex}
              size="sm"
              fullWidth
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {numField('Age (yrs)', age, setAge, 18, 85, 1)}
          {numField('Weight (kg)', weightKg, setWeightKg, 45, 160, 0.5)}
          {numField('Height (cm)', heightCm, setHeightCm, 140, 220, 1)}
        </div>
      </div>
    ) : step === 2 ? (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 hp-animate-fade" data-testid="wizard-step-2">
        <label className="block">
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Optimization Goal</span>
          <select
            value={goal}
            onChange={(e) => setGoal(e.target.value as GoalMode)}
            className="hp-input text-sm"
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
            className="hp-input text-sm"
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
            className="hp-input text-sm"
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
      className="hp-card border-teal-200/90 divide-y divide-slate-200 overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200/80 px-2.5 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5 text-teal-700" />
              <span>Quick Setup · Step {step + 1} of {STEPS.length}</span>
            </div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900">
              Tailor Your Portions, Minerals &amp; Local Market Prices
            </h2>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Dismiss personalization wizard"
            className="p-2 -mr-1 -mt-1 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper Pills */}
        <div className="grid grid-cols-3 gap-2" aria-label="Onboarding progress">
          {STEPS.map((s, idx) => {
            const done = idx < step;
            const current = idx === step;
            return (
              <button
                key={s.title}
                type="button"
                onClick={() => setStep(idx)}
                className={`flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-xl border text-left transition-colors ${
                  current
                    ? 'bg-teal-50/80 border-teal-300 text-teal-950'
                    : done
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-white border-slate-200/80 text-slate-500 hover:text-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                    done || current ? 'bg-teal-700 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" /> : idx + 1}
                </span>
                <span className="text-xs font-medium truncate">{s.title}</span>
              </button>
            );
          })}
        </div>

        {stepBody}
      </div>

      <div className="px-4 sm:px-6 py-3.5 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSkip}
          className="hp-btn-secondary text-xs"
        >
          Skip for now
        </button>
        <div className="flex gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="hp-btn-secondary text-xs"
            >
              Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="hp-btn-primary text-xs"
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
              className="hp-btn-primary text-xs"
            >
              Apply &amp; Scale My Plan
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
