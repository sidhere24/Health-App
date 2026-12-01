import { lazy, Suspense, useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import { DailyOverviewView } from './components/DailyOverviewView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnboardingWizard } from './components/OnboardingWizard';
import { type ActiveTab, SidebarNav } from './components/SidebarNav';
import { TopBar } from './components/TopBar';
import type { WeeklySection } from './components/WeeklyPrepView';
import { REGIONS } from './data/regions';
import { useAuthSync } from './state/useAuthSync';
import { STORAGE_KEY, useHydraPrepState } from './state/useHydraPrepState';
import type { DayOfWeek, MealSlot } from './types/nutrition';

const WeeklyPrepView = lazy(() =>
  import('./components/WeeklyPrepView').then((m) => ({ default: m.WeeklyPrepView }))
);
const GroceryListView = lazy(() =>
  import('./components/GroceryListView').then((m) => ({ default: m.GroceryListView }))
);
const LabInsightsView = lazy(() =>
  import('./components/LabInsightsView').then((m) => ({ default: m.LabInsightsView }))
);
const FoodIndexView = lazy(() =>
  import('./components/FoodIndexView').then((m) => ({ default: m.FoodIndexView }))
);
const NutritionAnalyticsView = lazy(() =>
  import('./features/analytics/NutritionAnalyticsView').then((m) => ({
    default: m.NutritionAnalyticsView,
  }))
);
const NotificationsView = lazy(() =>
  import('./features/notifications/NotificationsView').then((m) => ({
    default: m.NotificationsView,
  }))
);
const SubscriptionView = lazy(() =>
  import('./features/subscription/SubscriptionView').then((m) => ({
    default: m.SubscriptionView,
  }))
);
const SettingsView = lazy(() =>
  import('./features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const HelpSupportView = lazy(() =>
  import('./features/support/HelpSupportView').then((m) => ({ default: m.HelpSupportView }))
);

const AuthModal = lazy(() =>
  import('./features/auth/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const MealSwapModal = lazy(() =>
  import('./components/MealSwapModal').then((m) => ({ default: m.MealSwapModal }))
);
const CookModeModal = lazy(() =>
  import('./components/CookModeModal').then((m) => ({ default: m.CookModeModal }))
);
const AffiliateLinksModal = lazy(() =>
  import('./components/AffiliateLinksModal').then((m) => ({ default: m.AffiliateLinksModal }))
);
const CustomFoodModal = lazy(() =>
  import('./components/CustomFoodModal').then((m) => ({ default: m.CustomFoodModal }))
);
const QuickLogModal = lazy(() =>
  import('./components/QuickLogModal').then((m) => ({ default: m.QuickLogModal }))
);
const LegalComplianceModal = lazy(() =>
  import('./components/LegalComplianceModal').then((m) => ({ default: m.LegalComplianceModal }))
);

function SectionSkeleton() {
  return (
    <div className="space-y-4 py-4" aria-busy="true" aria-label="Loading view">
      <div className="skeleton h-28 w-full rounded-2xl" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="skeleton h-56 w-full rounded-2xl" />
        <div className="skeleton h-56 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [weeklySection, setWeeklySection] = useState<WeeklySection>('next_week');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<{
    day: DayOfWeek;
    slot: MealSlot;
    targetWeek: 'current' | 'next';
  } | null>(null);
  const [cookTarget, setCookTarget] = useState<{ day: DayOfWeek; slot: MealSlot } | null>(null);
  const [affiliateModalOpen, setAffiliateModalOpen] = useState(false);
  const [affiliateFocusFoodId, setAffiliateFocusFoodId] = useState<string | null>(null);
  const [customFoodModalOpen, setCustomFoodModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [quickLogModalOpen, setQuickLogModalOpen] = useState(false);
  const [localStorageWarningDismissed, setLocalStorageWarningDismissed] = useState(false);

  const hp = useHydraPrepState();
  const authSync = useAuthSync(hp.showToast);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  const handleSetAiConsentSynced = (granted: boolean) => {
    hp.handleSetAiConsent(granted);
    void authSync.syncConsentToCloud('ai_nutrition_processing', granted);
  };

  const hasStoredData = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return !!window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return false;
    }
  })();

  return (
    <div id="top" className="min-h-screen flex bg-base-100 text-base-content">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-primary focus:text-primary-content focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        profile={hp.state.profile}
        authUser={authSync.auth.user}
        unreadNotifications={authSync.unreadNotificationsCount}
        onOpenAuthModal={() => authSync.setAuthModalOpen(true)}
        onUpdateProfile={(next) => hp.setState((prev) => ({ ...prev, profile: next }))}
        onChangeLocation={hp.handleChangeLocation}
        onChangeDiet={hp.handleChangeDiet}
        onOpenAffiliateModal={() => {
          setAffiliateFocusFoodId(null);
          setAffiliateModalOpen(true);
        }}
        onOpenLegalModal={() => setLegalModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeTab={activeTab}
          textSize={hp.state.textSize}
          authUser={authSync.auth.user}
          unreadNotifications={authSync.unreadNotificationsCount}
          onToggleTextSize={hp.handleToggleTextSize}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenAuthModal={() => authSync.setAuthModalOpen(true)}
          onOpenNotifications={() => setActiveTab('notifications')}
          onExportGroceryCsv={hp.handleExportGroceryCsv}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 sm:px-6 lg:px-8 pt-5 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:py-7 max-w-[1240px] w-full mx-auto space-y-6 focus:outline-none"
        >
          {!localStorageWarningDismissed &&
            hasStoredData &&
            hp.state.onboardingComplete &&
            !authSync.auth.user && (
              <div
                role="note"
                className="bg-base-200 border border-base-content/10 rounded-xl px-3.5 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between gap-2.5 hp-animate-fade shadow-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-accent shrink-0" />
                  <p className="text-xs text-base-content/75 leading-snug truncate sm:whitespace-normal">
                    <strong className="font-medium text-base-content">Guest Mode active.</strong>{' '}
                    <span className="hidden sm:inline">
                      Sign in anytime to sync across Web &amp; Mobile, or export JSON/CSV backups.
                    </span>
                    <span className="sm:hidden">Sign in to sync devices.</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => authSync.setAuthModalOpen(true)}
                    className="btn btn-primary btn-xs min-h-[32px]"
                  >
                    Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocalStorageWarningDismissed(true)}
                    className="btn btn-ghost btn-xs min-h-[32px]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

          {activeTab === 'overview' && (
            <DailyOverviewView
              profile={hp.state.profile}
              targets={hp.targets}
              selectedDay={hp.state.selectedDay}
              onSelectDay={(day) => hp.setState((prev) => ({ ...prev, selectedDay: day }))}
              weekPlan={hp.state.weekPlan}
              multipliers={hp.state.multipliers}
              consumed={hp.state.consumed}
              foodsById={hp.localizedFoodsById}
              mealsById={hp.activeMealsById}
              affiliateConfig={hp.state.affiliateConfig}
              onToggleConsumed={hp.handleToggleConsumed}
              onChangeMultiplier={hp.handleChangeMultiplier}
              onOpenSwapModal={(day, slot) => setSwapTarget({ day, slot, targetWeek: 'current' })}
              onOpenCookMode={(day, slot) => setCookTarget({ day, slot })}
              onMarkAllDayConsumed={hp.handleMarkAllDayConsumed}
              onScaleWeekToTarget={hp.handleScaleWeekToTarget}
              onAdaptWeekDifficulty={hp.handleAdaptWeekDifficulty}
              onAdaptWeekAllergens={hp.handleAdaptWeekAllergens}
              onResetDefaults={hp.handleResetDefaults}
              hydrationGlasses={hp.state.hydration[hp.state.selectedDay] ?? 0}
              hydrationTarget={hp.hydrationTarget}
              onAdjustHydration={hp.handleAdjustHydration}
              weekHistory={hp.state.weekHistory}
              onStartNewWeek={hp.handleStartNewWeek}
              activeAiLocation={
                hp.state.isAiPlanActive && hp.state.aiLocalPlan
                  ? hp.state.aiLocalPlan.locationName
                  : null
              }
              onOpenAiPlanner={() => {
                setWeeklySection('ai');
                setActiveTab('weekly');
              }}
              onOpenQuickLog={() => setQuickLogModalOpen(true)}
              onJumpToNextWeek={() => {
                setWeeklySection('next_week');
                setActiveTab('weekly');
              }}
              onboardingSlot={
                !hp.state.onboardingComplete ? (
                  <OnboardingWizard
                    profile={hp.state.profile}
                    onApplyOnboarding={hp.handleApplyOnboarding}
                    onSkip={() => {
                      hp.setState((prev) => ({ ...prev, onboardingComplete: true }));
                      const symbol = REGIONS[hp.state.profile.locationId]?.currencySymbol ?? '₹';
                      hp.setSkipNote(
                        `Using default targets (${symbol}${hp.state.profile.dailyBudgetInr}/day) — customize anytime in your Profile.`
                      );
                      window.setTimeout(() => hp.setSkipNote(''), 5000);
                    }}
                  />
                ) : hp.skipNote ? (
                  <div role="status" aria-live="polite" className="alert alert-info alert-soft text-xs sm:text-sm">
                    <span>{hp.skipNote}</span>
                  </div>
                ) : undefined
              }
            />
          )}

          {activeTab !== 'overview' && (
            <Suspense fallback={<SectionSkeleton />}>
              {activeTab === 'weekly' && (
                <WeeklyPrepView
                  profile={hp.state.profile}
                  weekPlan={hp.state.weekPlan}
                  nextWeekPlan={hp.state.nextWeekPlan}
                  multipliers={hp.state.multipliers}
                  consumed={hp.state.consumed}
                  targets={hp.targets}
                  locationId={hp.state.profile.locationId}
                  householdServings={hp.state.profile.householdServings ?? 1}
                  pantryChecked={hp.state.pantryChecked}
                  nextWeekPrepDone={hp.state.nextWeekPrepDone}
                  foodsById={hp.localizedFoodsById}
                  mealsById={hp.activeMealsById}
                  batchTasks={hp.activeBatchTasks}
                  affiliateConfig={hp.state.affiliateConfig}
                  batchDone={hp.state.batchDone}
                  savedAiPlan={hp.state.aiLocalPlan}
                  isAiPlanActive={hp.state.isAiPlanActive}
                  activeSection={weeklySection}
                  onChangeSection={setWeeklySection}
                  onChangeHouseholdServings={hp.handleChangeHouseholdServings}
                  onGenerateNextWeek={hp.handleGenerateNextWeek}
                  onOpenSwapNextWeekMeal={(day, slot) =>
                    setSwapTarget({ day, slot, targetWeek: 'next' })
                  }
                  onToggleNextWeekPrepTask={hp.handleToggleNextWeekPrepTask}
                  onPromoteNextWeek={hp.handlePromoteNextWeek}
                  onJumpToGrocery={() => setActiveTab('grocery')}
                  onAiPlanGenerated={hp.handleAiPlanGenerated}
                  onApplyAiPlan={hp.handleApplyAiPlan}
                  onRestoreCuratedPlan={hp.handleRestoreCuratedPlan}
                  onToggleBatchTask={hp.handleToggleBatchTask}
                  onJumpToDay={(day) => {
                    hp.setState((prev) => ({ ...prev, selectedDay: day }));
                    setActiveTab('overview');
                  }}
                  onOpenSwapModal={(day, slot) =>
                    setSwapTarget({ day, slot, targetWeek: 'current' })
                  }
                  onAdaptWeekDifficulty={hp.handleAdaptWeekDifficulty}
                  onNotify={(msg) => hp.showToast(msg)}
                />
              )}

              {activeTab === 'analytics' && (
                <NutritionAnalyticsView
                  profile={hp.state.profile}
                  targets={hp.targets}
                  selectedDay={hp.state.selectedDay}
                  weekPlan={hp.state.weekPlan}
                  multipliers={hp.state.multipliers}
                  consumed={hp.state.consumed}
                  foodsById={hp.localizedFoodsById}
                  mealsById={hp.activeMealsById}
                  isAiPlanActive={hp.state.isAiPlanActive}
                  onJumpToSubscription={() => setActiveTab('subscription')}
                />
              )}

              {activeTab === 'grocery' && (
                <GroceryListView
                  weekPlan={hp.state.weekPlan}
                  multipliers={hp.state.multipliers}
                  locationId={hp.state.profile.locationId}
                  householdServings={hp.state.profile.householdServings ?? 1}
                  onChangeHouseholdServings={hp.handleChangeHouseholdServings}
                  foodsById={hp.localizedFoodsById}
                  mealsById={hp.activeMealsById}
                  affiliateConfig={hp.state.affiliateConfig}
                  pantryChecked={hp.state.pantryChecked}
                  onTogglePantryItem={hp.handleTogglePantryItem}
                  onClearPantryChecked={hp.handleClearPantryChecked}
                  onOpenAffiliateModal={(foodId) => {
                    setAffiliateFocusFoodId(foodId ?? null);
                    setAffiliateModalOpen(true);
                  }}
                  onOpenLegalModal={() => setLegalModalOpen(true)}
                  onJumpToLabs={() => setActiveTab('labs')}
                  onNotify={(msg) => hp.showToast(msg)}
                />
              )}

              {activeTab === 'labs' && (
                <LabInsightsView
                  profile={hp.state.profile}
                  savedReport={hp.state.labReport}
                  labHistory={hp.state.labHistory}
                  aiConsentGranted={hp.state.aiConsentGranted}
                  onSetAiConsent={handleSetAiConsentSynced}
                  onReportGenerated={hp.handleLabReportGenerated}
                  onSelectHistoryEntry={hp.handleSelectLabHistoryEntry}
                  onDeleteHistoryEntry={hp.handleDeleteLabHistoryEntry}
                  onJumpToNextWeek={() => {
                    setWeeklySection('next_week');
                    setActiveTab('weekly');
                  }}
                  onNotify={(msg) => hp.showToast(msg)}
                />
              )}

              {activeTab === 'foods' && (
                <FoodIndexView
                  locationId={hp.state.profile.locationId}
                  sex={hp.state.profile.sex}
                  foods={hp.localizedFoods}
                  affiliateConfig={hp.state.affiliateConfig}
                  onOpenAddFoodModal={() => setCustomFoodModalOpen(true)}
                  onOpenAffiliateModal={(foodId) => {
                    setAffiliateFocusFoodId(foodId ?? null);
                    setAffiliateModalOpen(true);
                  }}
                  onDeleteCustomFood={hp.handleDeleteCustomFood}
                  onAddMealToPlan={hp.handleAddMealToPlan}
                />
              )}

              {activeTab === 'notifications' && (
                <NotificationsView
                  authUser={authSync.auth.user}
                  notifications={authSync.notifications}
                  selectedDay={hp.state.selectedDay}
                  hydrationGlasses={hp.state.hydration[hp.state.selectedDay] ?? 0}
                  hydrationTarget={hp.hydrationTarget}
                  onMarkRead={authSync.handleMarkNotificationRead}
                  onMarkAllRead={authSync.handleMarkAllNotificationsRead}
                  onOpenAuthModal={() => authSync.setAuthModalOpen(true)}
                  onJumpToOverview={() => setActiveTab('overview')}
                  onJumpToWeekly={() => setActiveTab('weekly')}
                />
              )}

              {activeTab === 'subscription' && (
                <SubscriptionView
                  locationId={hp.state.profile.locationId}
                  authUser={authSync.auth.user}
                  accessToken={authSync.auth.accessToken}
                  subscription={authSync.subscription}
                  onSelectPreviewTier={authSync.handleSelectPreviewTier}
                  onCancelSubscription={authSync.handleCancelSubscription}
                  onRestorePurchases={authSync.handleRestorePurchases}
                  onOpenAuthModal={() => authSync.setAuthModalOpen(true)}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  profile={hp.state.profile}
                  textSize={hp.state.textSize}
                  aiConsentGranted={hp.state.aiConsentGranted}
                  authUser={authSync.auth.user}
                  activeHealthModules={hp.state.activeHealthModules}
                  onChangeLocation={hp.handleChangeLocation}
                  onToggleHealthModule={hp.handleToggleHealthModule}
                  onToggleTextSize={hp.handleToggleTextSize}
                  onSetAiConsent={handleSetAiConsentSynced}
                  onExportBackup={hp.handleExportBackupJson}
                  onImportBackup={(raw) => {
                    const r = hp.handleImportBackupJson(raw);
                    return { ok: r.ok, error: r.message };
                  }}
                  onExportCloudArchive={authSync.handleExportCloudArchive}
                  onDeleteCloudAccount={authSync.handleDeleteCloudAccount}
                  onOpenAuthModal={() => authSync.setAuthModalOpen(true)}
                  onSignOut={authSync.handleSignOut}
                  onClearLocalData={hp.handleClearAllLocalData}
                  onNotify={(msg) => hp.showToast(msg)}
                />
              )}

              {activeTab === 'support' && (
                <HelpSupportView
                  onOpenLegalModal={() => setLegalModalOpen(true)}
                  onExportBackup={hp.handleExportBackupJson}
                  onJumpToSettings={() => setActiveTab('settings')}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      <Suspense fallback={null}>
        {authSync.authModalOpen && (
          <AuthModal
            isOpen={authSync.authModalOpen}
            onClose={() => authSync.setAuthModalOpen(false)}
            onAuthenticated={(session, isNew) =>
              authSync.handleAuthenticated(session, isNew, {
                profile: hp.state.profile,
                weekPlan: hp.state.weekPlan,
                nextWeekPlan: hp.state.nextWeekPlan,
                multipliers: hp.state.multipliers,
                consumed: hp.state.consumed,
                hydration: hp.state.hydration,
                pantryChecked: hp.state.pantryChecked,
                customFoods: hp.state.customFoods,
                customMeals: hp.state.customMeals,
                labHistory: hp.state.labHistory,
                affiliateConfig: hp.state.affiliateConfig,
                aiConsentGranted: hp.state.aiConsentGranted,
                textSize: hp.state.textSize,
              })
            }
          />
        )}

        {swapTarget && (
          <MealSwapModal
            isOpen={true}
            day={swapTarget.day}
            slot={swapTarget.slot}
            currentMealId={
              swapTarget.targetWeek === 'next'
                ? hp.state.nextWeekPlan[swapTarget.day][swapTarget.slot]
                : hp.state.weekPlan[swapTarget.day][swapTarget.slot]
            }
            portionMultiplier={hp.state.multipliers[swapTarget.day][swapTarget.slot]}
            locationId={hp.state.profile.locationId}
            diet={hp.state.profile.diet}
            sex={hp.state.profile.sex}
            excludedAllergens={hp.state.profile.excludedAllergens ?? []}
            foodsById={hp.localizedFoodsById}
            mealLibrary={hp.activeMealLibrary}
            onSelectMeal={(mealId) =>
              hp.handleSelectMealForSwap(swapTarget.day, swapTarget.slot, swapTarget.targetWeek, mealId)
            }
            onClose={() => setSwapTarget(null)}
          />
        )}

        {cookTarget && hp.activeMealsById[hp.state.weekPlan[cookTarget.day][cookTarget.slot]] && (
          <CookModeModal
            isOpen={true}
            day={cookTarget.day}
            slot={cookTarget.slot}
            meal={hp.activeMealsById[hp.state.weekPlan[cookTarget.day][cookTarget.slot]]}
            portionMultiplier={hp.state.multipliers[cookTarget.day][cookTarget.slot]}
            isConsumed={hp.state.consumed[cookTarget.day][cookTarget.slot]}
            foodsById={hp.localizedFoodsById}
            onMarkConsumed={() => {
              if (!hp.state.consumed[cookTarget.day][cookTarget.slot]) {
                hp.handleToggleConsumed(cookTarget.day, cookTarget.slot);
              }
            }}
            onClose={() => setCookTarget(null)}
          />
        )}

        {affiliateModalOpen && (
          <AffiliateLinksModal
            isOpen={affiliateModalOpen}
            foods={hp.localizedFoods}
            config={hp.state.affiliateConfig}
            initialFocusFoodId={affiliateFocusFoodId}
            onUpdateConfig={(next) =>
              hp.setState((prev) => ({
                ...prev,
                affiliateConfig: {
                  ...next,
                  affiliateTag: hp.DEFAULT_AMAZON_PARTNER_TAG,
                },
              }))
            }
            onClose={() => {
              setAffiliateModalOpen(false);
              setAffiliateFocusFoodId(null);
            }}
          />
        )}

        {customFoodModalOpen && (
          <CustomFoodModal
            isOpen={customFoodModalOpen}
            locationId={hp.state.profile.locationId}
            onAddFood={hp.handleAddCustomFood}
            onClose={() => setCustomFoodModalOpen(false)}
          />
        )}

        {quickLogModalOpen && (
          <QuickLogModal
            isOpen={quickLogModalOpen}
            selectedDay={hp.state.selectedDay}
            profile={hp.state.profile}
            targets={hp.targets}
            foodsById={hp.localizedFoodsById}
            mealsById={hp.activeMealsById}
            aiConsentGranted={hp.state.aiConsentGranted}
            onSetAiConsent={handleSetAiConsentSynced}
            onConfirmVoiceOrPhoto={hp.handleConfirmVoiceOrPhoto}
            onClose={() => setQuickLogModalOpen(false)}
          />
        )}

        {legalModalOpen && (
          <LegalComplianceModal
            isOpen={legalModalOpen}
            onClose={() => setLegalModalOpen(false)}
            aiConsentGranted={hp.state.aiConsentGranted}
            onSetAiConsent={handleSetAiConsentSynced}
            onExportBackup={hp.handleExportBackupJson}
            onImportBackup={hp.handleImportBackupJson}
            onClearAllData={() => {
              hp.handleClearAllLocalData();
              setLegalModalOpen(false);
            }}
          />
        )}
      </Suspense>

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenProfileDrawer={() => setMobileMenuOpen(true)}
      />

      {hp.toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 flex items-center justify-between gap-3 px-4 py-3 bg-neutral text-neutral-content rounded-2xl shadow-xl border border-base-content/15 max-w-md hp-animate-sheet"
        >
          <span className="text-xs sm:text-sm font-medium leading-snug">{hp.toast.message}</span>
          <div className="flex items-center gap-1 shrink-0">
            {hp.toast.undo && (
              <button
                type="button"
                onClick={hp.toast.undo}
                className="btn btn-ghost btn-xs text-secondary min-h-[36px] gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => hp.setToast(null)}
              aria-label="Dismiss notification"
              className="btn btn-ghost btn-square btn-xs min-h-[36px] min-w-[36px]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
