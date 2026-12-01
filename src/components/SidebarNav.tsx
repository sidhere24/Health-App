import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Cloud,
  Crown,
  FlaskConical,
  HelpCircle,
  Leaf,
  Minus,
  Plus,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Users,
  X,
} from 'lucide-react';
import {
  AGE_GROUPS,
  getAgeGroupForAge,
  getWeightClassForWeight,
  REGIONS,
  WEIGHT_CLASSES,
} from '../data/regions';
import type { AuthUserSummary } from '../services/apiClient';
import type {
  ActivityLevel,
  AgeGroupId,
  AllergenId,
  BiologicalSex,
  DietPreference,
  GoalMode,
  LocationId,
  UserProfile,
  WeightClassId,
} from '../types/nutrition';
import { ALLERGEN_OPTIONS } from '../utils/nutrition';
import { BrandMark } from './ui/BrandMark';
import { SegmentedControl } from './ui/SegmentedControl';

export type ActiveTab =
  | 'overview'
  | 'weekly'
  | 'analytics'
  | 'grocery'
  | 'labs'
  | 'foods'
  | 'notifications'
  | 'subscription'
  | 'settings'
  | 'support';

interface SidebarNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  profile: UserProfile;
  authUser: AuthUserSummary | null;
  unreadNotifications: number;
  onOpenAuthModal: () => void;
  onUpdateProfile: (next: UserProfile) => void;
  onChangeLocation: (locationId: LocationId) => void;
  onChangeDiet: (diet: DietPreference) => void;
  onOpenAffiliateModal: () => void;
  onOpenLegalModal: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV: { id: ActiveTab; label: string; icon: typeof CheckSquare }[] = [
  { id: 'overview', label: 'Daily Tracker', icon: CheckSquare },
  { id: 'weekly', label: 'Next & Weekly', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics & RDIs', icon: BarChart3 },
  { id: 'grocery', label: 'Grocery List', icon: ShoppingBag },
  { id: 'labs', label: 'Lab Tests AI', icon: FlaskConical },
  { id: 'foods', label: 'Food Discovery', icon: Leaf },
];

const SECONDARY_NAV: { id: ActiveTab; label: string; icon: typeof Settings }[] = [
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'subscription', label: 'Plans & Tiers', icon: Crown },
  { id: 'settings', label: 'Settings & Privacy', icon: Settings },
  { id: 'support', label: 'Help & Support', icon: HelpCircle },
];

const SEX_OPTIONS: Array<{ value: BiologicalSex; label: string }> = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'neutral', label: 'Neutral' },
];

export function SidebarNav({
  activeTab,
  onSelectTab,
  profile,
  authUser,
  unreadNotifications,
  onOpenAuthModal,
  onUpdateProfile,
  onChangeLocation,
  onChangeDiet,
  onOpenAffiliateModal,
  onOpenLegalModal,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const [showAdvancedProfile, setShowAdvancedProfile] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const region = REGIONS[profile.locationId] ?? REGIONS.hyderabad;
  const activeAgeGroup = getAgeGroupForAge(profile.age);
  const activeWeightClass = getWeightClassForWeight(profile.weightKg);
  const currentSex: BiologicalSex = profile.sex ?? 'male';
  const householdServings = Math.max(1, Math.min(6, profile.householdServings ?? 1));
  const excludedAllergens = profile.excludedAllergens ?? [];

  const handleToggleAllergen = (allergen: AllergenId) => {
    const exists = excludedAllergens.includes(allergen);
    const nextAllergens = exists
      ? excludedAllergens.filter((a) => a !== allergen)
      : [...excludedAllergens, allergen];
    onUpdateProfile({ ...profile, excludedAllergens: nextAllergens });
  };

  const handleSelect = (tab: ActiveTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const sexLabel = currentSex === 'female' ? 'Female' : currentSex === 'male' ? 'Male' : 'Neutral';

  const renderNavButton = (item: { id: ActiveTab; label: string; icon: typeof CheckSquare }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] lg:min-h-[37px] rounded-xl text-left transition-all duration-150 whitespace-nowrap shrink-0 ${
          isActive
            ? 'bg-base-100 text-base-content font-semibold shadow-xs ring-1 ring-primary/20'
            : 'text-base-content/75 hover:bg-base-300/60 hover:text-base-content font-medium'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors ${
              isActive ? 'text-primary' : 'text-base-content/45'
            }`}
          />
          <span className="text-[13.5px] leading-none truncate">{item.label}</span>
        </span>
        {item.id === 'notifications' && unreadNotifications > 0 && (
          <span className="shrink-0 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-primary-content text-[11px] font-mono font-semibold">
            {unreadNotifications}
          </span>
        )}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-base-200 border-r border-base-content/10 overflow-y-auto pb-safe">
      <div>
        <div className="flex items-center justify-between px-4 h-14 border-b border-base-content/10 shrink-0">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleSelect('overview');
            }}
            className="flex items-center gap-2.5 min-h-[44px] lg:min-h-[36px] whitespace-nowrap shrink-0 group"
          >
            <BrandMark className="w-7 h-7 transition-transform duration-150 group-hover:scale-[1.03]" />
            <div className="leading-tight">
              <span className="font-display text-[15px] font-semibold tracking-tight text-base-content block">
                HydraPrep
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-base-content/50 block">
                Wellness 2.0
              </span>
            </div>
          </a>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden btn btn-ghost btn-sm btn-square min-h-[44px] min-w-[44px]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Main Navigation" className="p-2.5 space-y-3">
          <div className="space-y-0.5">{PRIMARY_NAV.map(renderNavButton)}</div>
          <div className="pt-2 border-t border-base-content/10 space-y-0.5">
            <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-base-content/45 block mb-1">
              Wellness &amp; Account
            </span>
            {SECONDARY_NAV.map(renderNavButton)}
          </div>
        </nav>
      </div>

      {/* Progressive-Disclosure Profile Area */}
      <div className="p-4 border-t border-base-content/10 space-y-3.5">
        {/* Auth / Cloud Sync Strip */}
        <button
          type="button"
          onClick={() => {
            onOpenAuthModal();
            onCloseMobile();
          }}
          className="w-full rounded-xl bg-base-100 border border-base-content/10 px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="w-4 h-4 text-primary shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-base-content truncate">
                {authUser ? authUser.displayName : 'Guest Workspace'}
              </div>
              <div className="text-[11px] text-base-content/55 truncate">
                {authUser ? 'Cloud Sync Active' : 'Sign in to sync devices'}
              </div>
            </div>
          </div>
          {!authUser && <span className="badge badge-primary badge-soft badge-xs">Sync</span>}
        </button>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-base-content/45">
              Profile
            </span>
            <span className="text-[11px] font-medium text-base-content/60">
              {region.shortLabel}
            </span>
          </div>
          <p className="text-xs text-base-content/75 font-medium">
            {sexLabel} · {profile.age} yrs · {householdServings}{' '}
            {householdServings === 1 ? 'person' : 'people'}
          </p>
        </div>

        <div>
          <span className="block text-[11px] font-medium text-base-content/65 mb-1.5">
            Physiology
          </span>
          <SegmentedControl
            label="Select biological sex for calorie and mineral targets"
            value={currentSex}
            options={SEX_OPTIONS}
            onChange={(sex) => onUpdateProfile({ ...profile, sex })}
            size="sm"
            fullWidth
          />
        </div>

        <div className="space-y-2.5">
          <label className="block">
            <span className="block text-[11px] font-medium text-base-content/65 mb-1">
              City &amp; Local Markets
            </span>
            <select
              aria-label="Location and Local Markets"
              value={profile.locationId}
              onChange={(e) => onChangeLocation(e.target.value as LocationId)}
              className="hp-input text-xs"
            >
              {Object.values(REGIONS).map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] font-medium text-base-content/65 mb-1">
              Age Group
            </span>
            <select
              value={activeAgeGroup.id}
              onChange={(e) => {
                const preset = AGE_GROUPS.find((g) => g.id === (e.target.value as AgeGroupId));
                if (preset) onUpdateProfile({ ...profile, age: preset.defaultAge });
              }}
              className="hp-input text-xs"
            >
              {AGE_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] font-medium text-base-content/65 mb-1">
              Dietary Preference
            </span>
            <select
              value={profile.diet ?? 'non-veg'}
              onChange={(e) => onChangeDiet(e.target.value as DietPreference)}
              className="hp-input text-xs"
            >
              <option value="non-veg">Non-Veg (All Whole Foods)</option>
              <option value="eggetarian">Eggetarian (Eggs &amp; Veg)</option>
              <option value="vegetarian">Vegetarian (Plant &amp; Dairy)</option>
            </select>
          </label>
        </div>

        <div className="pt-2 border-t border-base-content/10">
          <button
            type="button"
            onClick={() => setShowAdvancedProfile((prev) => !prev)}
            aria-expanded={showAdvancedProfile}
            className="w-full flex items-center justify-between py-1.5 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-base-content/80 hover:text-base-content transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
              <span>
                Household, Allergies &amp; Stats
                {excludedAllergens.length > 0 ? ` (${excludedAllergens.length})` : ''}
              </span>
            </span>
            {showAdvancedProfile ? (
              <ChevronUp className="w-4 h-4 text-base-content/45" />
            ) : (
              <ChevronDown className="w-4 h-4 text-base-content/45" />
            )}
          </button>

          {showAdvancedProfile && (
            <div className="space-y-3 pt-2 hp-animate-fade">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-base-content/70">
                  <Users className="w-3.5 h-3.5 text-primary" />
                  <span>Household</span>
                </span>
                <div className="inline-flex items-center bg-base-100 border border-base-content/15 rounded-lg p-0.5">
                  <button
                    type="button"
                    aria-label="Decrease household servings"
                    disabled={householdServings <= 1}
                    onClick={() =>
                      onUpdateProfile({
                        ...profile,
                        householdServings: Math.max(1, householdServings - 1),
                      })
                    }
                    className="w-11 h-11 lg:w-7 lg:h-7 flex items-center justify-center rounded-md text-base-content/75 hover:bg-base-300 disabled:opacity-40 transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-xs font-mono tabular-nums font-semibold text-base-content">
                    {householdServings}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase household servings"
                    disabled={householdServings >= 6}
                    onClick={() =>
                      onUpdateProfile({
                        ...profile,
                        householdServings: Math.min(6, householdServings + 1),
                      })
                    }
                    className="w-11 h-11 lg:w-7 lg:h-7 flex items-center justify-center rounded-md text-base-content/75 hover:bg-base-300 disabled:opacity-40 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-medium text-base-content/65 mb-1.5">
                  Exclude Allergens
                </span>
                <div
                  role="group"
                  aria-label="Exclude allergens from meal plan"
                  className="flex flex-wrap gap-1.5"
                >
                  {ALLERGEN_OPTIONS.map((opt) => {
                    const excluded = excludedAllergens.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={excluded}
                        onClick={() => handleToggleAllergen(opt.id)}
                        className={`px-2.5 py-1.5 min-h-[44px] lg:min-h-[32px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          excluded
                            ? 'bg-warning/15 border-warning/40 text-base-content'
                            : 'bg-base-100 border-base-content/15 text-base-content/75 hover:text-base-content'
                        }`}
                      >
                        {excluded ? `No ${opt.label}` : opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="block text-[11px] font-medium text-base-content/65 mb-1">
                  Weight Class
                </span>
                <select
                  value={activeWeightClass.id}
                  onChange={(e) => {
                    const preset = WEIGHT_CLASSES.find(
                      (w) => w.id === (e.target.value as WeightClassId)
                    );
                    if (preset) onUpdateProfile({ ...profile, weightKg: preset.defaultWeightKg });
                  }}
                  className="hp-input text-xs"
                >
                  {WEIGHT_CLASSES.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="block text-[11px] text-base-content/65 mb-1">Age</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={18}
                    max={85}
                    value={profile.age}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 18 && val <= 85) {
                        onUpdateProfile({ ...profile, age: val });
                      }
                    }}
                    className="hp-input px-2 text-xs font-mono tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] text-base-content/65 mb-1">Wt (kg)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={40}
                    max={160}
                    value={profile.weightKg}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 40 && val <= 160) {
                        onUpdateProfile({ ...profile, weightKg: val });
                      }
                    }}
                    className="hp-input px-2 text-xs font-mono tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] text-base-content/65 mb-1">Ht (cm)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={135}
                    max={220}
                    value={profile.heightCm}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 135 && val <= 220) {
                        onUpdateProfile({ ...profile, heightCm: val });
                      }
                    }}
                    className="hp-input px-2 text-xs font-mono tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="block text-[11px] font-medium text-base-content/65 mb-1">
                  Nutrition Goal
                </span>
                <select
                  value={profile.goal}
                  onChange={(e) => onUpdateProfile({ ...profile, goal: e.target.value as GoalMode })}
                  className="hp-input text-xs"
                >
                  <option value="recomp">Tone &amp; Recomp</option>
                  <option value="fat-loss">Steady Fat Loss</option>
                  <option value="lean-gain">Lean Strength Gain</option>
                </select>
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-base-content/65 mb-1">
                  Weekly Activity
                </span>
                <select
                  value={profile.activity}
                  onChange={(e) =>
                    onUpdateProfile({ ...profile, activity: e.target.value as ActivityLevel })
                  }
                  className="hp-input text-xs"
                >
                  <option value="moderate">Light–Moderate (2–3d/wk)</option>
                  <option value="active">Active (4–5d/wk)</option>
                  <option value="athlete">High Volume (6d/wk)</option>
                </select>
              </label>

              <label className="block">
                <div className="flex items-center justify-between text-[11px] text-base-content/65 mb-1.5">
                  <span className="font-medium">Daily Budget Cap</span>
                  <span className="font-mono tabular-nums font-semibold text-base-content">
                    {region.currencySymbol}
                    {profile.dailyBudgetInr}
                  </span>
                </div>
                <input
                  type="range"
                  min={region.minBudget}
                  max={region.maxBudget}
                  step={region.budgetStep}
                  value={profile.dailyBudgetInr}
                  onChange={(e) =>
                    onUpdateProfile({ ...profile, dailyBudgetInr: Number(e.target.value) })
                  }
                  className="range range-primary range-xs w-full"
                />
              </label>
            </div>
          )}
        </div>

        <div className="space-y-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onOpenAffiliateModal();
              onCloseMobile();
            }}
            className="hp-btn-secondary w-full text-xs lg:min-h-[36px]"
          >
            <Store className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Preferred Grocery Store</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenLegalModal();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[44px] lg:min-h-[34px] text-xs font-medium text-base-content/65 hover:text-base-content hover:bg-base-300/60 rounded-xl transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Privacy &amp; Disclosures</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex hp-animate-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation and profile drawer"
        >
          <div
            className="fixed inset-0 bg-neutral/50 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-80 max-w-[88vw] h-full z-10 shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
