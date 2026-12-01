import { useEffect, useState } from 'react';
import { BarChart3, Check, Crown, Receipt, RotateCcw, ShieldCheck, Sparkles, Tag, Users } from 'lucide-react';
import {
  COUNTRY_MARKET_CONFIGS,
  type CountryCode,
  ENTITLEMENT_MATRIX,
  mapLegacyLocationToCountry,
  type SubscriptionTier,
} from '../../../packages/domain/src/index';
import { v1Api, type AuthUserSummary, type ServerSubscription } from '../../services/apiClient';
import type { LocationId } from '../../types/nutrition';

interface SubscriptionViewProps {
  locationId: LocationId;
  authUser: AuthUserSummary | null;
  accessToken?: string | null;
  subscription: ServerSubscription | null;
  onSelectPreviewTier: (tier: SubscriptionTier, currencyCode: string, promoCode?: string) => Promise<void>;
  onCancelSubscription?: () => Promise<void>;
  onRestorePurchases?: () => Promise<void>;
  onOpenAuthModal: () => void;
}

const PRICING_BY_COUNTRY: Record<
  CountryCode,
  { symbol: string; code: string; prices: Record<SubscriptionTier, string> }
> = {
  IN: {
    symbol: '₹',
    code: 'INR',
    prices: { free: '₹0', premium: '₹399/mo', pro: '₹799/mo', family: '₹1,199/mo' },
  },
  US: {
    symbol: '$',
    code: 'USD',
    prices: { free: '$0', premium: '$9.99/mo', pro: '$19.99/mo', family: '$29.99/mo' },
  },
  GB: {
    symbol: '£',
    code: 'GBP',
    prices: { free: '£0', premium: '£7.99/mo', pro: '£15.99/mo', family: '£23.99/mo' },
  },
};

const TIERS: Array<{
  id: SubscriptionTier;
  name: string;
  tagline: string;
  highlighted?: boolean;
  bullets: string[];
}> = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Core nutrition, meal prep & full data portability',
    bullets: [
      'Full 7-day meal planner & grocery lists',
      'Deterministic calorie, protein & macro tracking',
      '1 AI meal plan/mo · 2 voice logs/day · 1 photo log/day',
      'JSON & CSV data export included always',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    tagline: 'Personal nutrition intelligence & daily AI coaching',
    highlighted: true,
    bullets: [
      '18-nutrient regional RDI intelligence & gaps',
      '8 AI regional plans/mo · 15 daily voice & photo logs',
      '2 AI lab reports/mo & 90-day trend history',
      'Priority smart whole-food substitutions',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Longitudinal biomarkers & unlimited history',
    bullets: [
      '10-year biomarker & nutrition history vault',
      '60 AI meal plans/mo · 50 daily voice & photo logs',
      '10 AI lab insights/mo & clinician summary export',
      'Deep metabolic & hormonal wellness analytics',
    ],
  },
  {
    id: 'family',
    name: 'Family / Coach',
    tagline: 'Up to 5 household profiles & shared grocery lists',
    bullets: [
      'Up to 5 individual household nutrition profiles',
      'Shared weekly grocery lists & pantry sync',
      '100 AI meal plans/mo · 25 lab insights/mo',
      'Multi-member dietary & allergen guardrails',
    ],
  },
];

export function SubscriptionView({
  locationId,
  authUser,
  accessToken,
  subscription,
  onSelectPreviewTier,
  onCancelSubscription,
  onRestorePurchases,
  onOpenAuthModal,
}: SubscriptionViewProps) {
  const defaultCountry = mapLegacyLocationToCountry(locationId);
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>(defaultCountry);
  const [promoCode, setPromoCode] = useState('');
  const [busyTier, setBusyTier] = useState<SubscriptionTier | null>(null);
  const [billingHistory, setBillingHistory] = useState<
    Array<{ id: string; provider: string; eventType: string; tier: string; amountLabel: string; status: string; createdAt: string }>
  >([]);
  const [kpiSummary, setKpiSummary] = useState<{
    totalUsers: number;
    paidSubscribers: number;
    conversionPct: number;
    mrrUsd: number;
    totalAiCalls: number;
    avgAiCostPerUserUsd: number;
  } | null>(null);

  useEffect(() => {
    if (!accessToken) {
      setBillingHistory([]);
      setKpiSummary(null);
      return;
    }
    Promise.all([
      v1Api.getBillingHistory(accessToken).catch(() => ({ history: [] })),
      v1Api.getBusinessMetricsSummary(accessToken).catch(() => null),
    ]).then(([hist, kpi]) => {
      setBillingHistory(hist.history);
      if (kpi) setKpiSummary(kpi);
    });
  }, [accessToken, subscription?.tier, subscription?.status]);

  const activeTier: SubscriptionTier = subscription?.tier ?? 'free';
  const activeEntitlements = ENTITLEMENT_MATRIX[activeTier];
  const pricing = PRICING_BY_COUNTRY[selectedCountry];
  const market = COUNTRY_MARKET_CONFIGS[selectedCountry];

  return (
    <div className="space-y-6">
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 sm:p-6 gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge badge-primary badge-soft badge-sm gap-1">
                  <Crown className="w-3 h-3" />
                  Current Plan: {activeTier.toUpperCase()}
                </span>
                <span className="badge badge-outline badge-sm">
                  {market.name} ({pricing.code})
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold">
                Plans, Entitlements &amp; AI Quotas
              </h2>
              <p className="text-sm text-base-content/70">
                Core whole-food tracking and data exports remain free forever. Paid tiers unlock higher AI coach quotas, multi-year lab trends, and household profiles.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-base-100 p-1 rounded-xl border border-base-content/10 self-start">
              {(['IN', 'US', 'GB'] as CountryCode[]).map((cc) => (
                <button
                  key={cc}
                  type="button"
                  onClick={() => setSelectedCountry(cc)}
                  className={`btn btn-xs min-h-[34px] ${
                    selectedCountry === cc ? 'btn-primary' : 'btn-ghost'
                  }`}
                >
                  {PRICING_BY_COUNTRY[cc].code}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-base-100 border border-base-content/10 p-3">
              <div className="text-[11px] text-base-content/60">AI Meal Plans / mo</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {subscription?.aiPlansUsed ?? 0} / {activeEntitlements.aiPlansPerMonth}
              </div>
            </div>
            <div className="rounded-xl bg-base-100 border border-base-content/10 p-3">
              <div className="text-[11px] text-base-content/60">Voice Logs / day</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {subscription?.aiVoiceUsed ?? 0} / {activeEntitlements.aiVoiceLogsPerDay}
              </div>
            </div>
            <div className="rounded-xl bg-base-100 border border-base-content/10 p-3">
              <div className="text-[11px] text-base-content/60">Lab Analyses / mo</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {subscription?.aiLabUsed ?? 0} / {activeEntitlements.labAnalysesPerMonth}
              </div>
            </div>
            <div className="rounded-xl bg-base-100 border border-base-content/10 p-3">
              <div className="text-[11px] text-base-content/60">Household Profiles</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-primary" />
                <span>Up to {activeEntitlements.maxHouseholdProfiles}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {!authUser && (
        <div className="alert alert-soft bg-base-200 border border-primary/20">
          <Sparkles className="w-4 h-4 text-primary shrink-0" />
          <div className="text-xs sm:text-sm">
            Sign in to save your tier entitlement across Web, Android &amp; iOS.
          </div>
          <button type="button" onClick={onOpenAuthModal} className="btn btn-primary btn-xs">
            Sign In
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {TIERS.map((tier) => {
          const isCurrent = activeTier === tier.id;
          return (
            <article
              key={tier.id}
              className={`card bg-base-200 border transition-all ${
                tier.highlighted
                  ? 'border-primary shadow-md'
                  : 'border-base-content/10 shadow-xs'
              }`}
            >
              <div className="card-body p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold">{tier.name}</h3>
                    {tier.highlighted && (
                      <span className="badge badge-primary badge-xs">Most Popular</span>
                    )}
                  </div>
                  <div>
                    <div className="text-2xl font-bold font-display text-primary tabular-nums">
                      {pricing.prices[tier.id]}
                    </div>
                    <p className="text-xs text-base-content/65 mt-1">{tier.tagline}</p>
                  </div>
                  <ul className="space-y-2 pt-2 border-t border-base-content/10">
                    {tier.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-xs text-base-content/80">
                        <Check className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || busyTier === tier.id}
                  onClick={async () => {
                    if (!authUser) {
                      onOpenAuthModal();
                      return;
                    }
                    setBusyTier(tier.id);
                    try {
                      await onSelectPreviewTier(tier.id, pricing.code, promoCode);
                    } finally {
                      setBusyTier(null);
                    }
                  }}
                  className={`btn w-full min-h-[42px] btn-sm ${
                    isCurrent
                      ? 'bg-base-300 text-base-content/80 border-base-content/15 disabled:bg-base-300 disabled:text-base-content/80 disabled:opacity-90'
                      : tier.highlighted
                        ? 'btn-primary'
                        : 'btn-outline'
                  }`}
                >
                  {isCurrent
                    ? 'Active Plan'
                    : busyTier === tier.id
                      ? 'Updating...'
                      : `Preview ${tier.name}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Promo Code, Restore & Cancellation Controls */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-base-content shrink-0">
              <Tag className="w-4 h-4 text-primary" />
              <span>Promo Code (Try HYDRAPREP30 or FOUNDER14):</span>
            </div>
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="e.g. HYDRAPREP30"
              className="hp-input max-w-[200px] text-xs font-mono uppercase"
            />
          </div>

          {authUser && (
            <div className="flex flex-wrap items-center gap-2">
              {onRestorePurchases && (
                <button
                  type="button"
                  onClick={() => void onRestorePurchases()}
                  className="btn btn-outline btn-sm min-h-[38px] gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Purchases</span>
                </button>
              )}
              {activeTier !== 'free' && onCancelSubscription && (
                <button
                  type="button"
                  onClick={() => void onCancelSubscription()}
                  className="btn btn-ghost btn-sm text-error min-h-[38px]"
                >
                  Cancel Subscription
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Billing History & Internal Commercial Unit-Economics KPIs */}
      {authUser && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="card bg-base-200 border border-base-content/10 shadow-xs">
            <div className="card-body p-5 space-y-3">
              <h3 className="font-display text-sm font-bold flex items-center gap-2">
                <Receipt className="w-4 h-4 text-primary" />
                <span>Billing &amp; Entitlement History</span>
              </h3>
              {billingHistory.length === 0 ? (
                <p className="text-xs text-base-content/60">No transactions yet on this account.</p>
              ) : (
                <div className="space-y-2">
                  {billingHistory.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-base-100 border border-base-content/10 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold capitalize">
                          {item.tier} ({item.provider})
                        </div>
                        <div className="text-[11px] text-base-content/55 font-mono">
                          {item.amountLabel} · {item.status}
                        </div>
                      </div>
                      <span className="text-[11px] text-base-content/45 font-mono">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {kpiSummary && (
            <section className="card bg-base-200 border border-base-content/10 shadow-xs">
              <div className="card-body p-5 space-y-3">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  <span>Commercial &amp; AI Unit Economics (Workspace Metrics)</span>
                </h3>
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl bg-base-100 border border-base-content/10 p-2.5">
                    <div className="text-base-content/60">Accounts</div>
                    <div className="text-base font-bold font-mono">{kpiSummary.totalUsers}</div>
                  </div>
                  <div className="rounded-xl bg-base-100 border border-base-content/10 p-2.5">
                    <div className="text-base-content/60">Paid Conv.</div>
                    <div className="text-base font-bold font-mono">{kpiSummary.conversionPct}%</div>
                  </div>
                  <div className="rounded-xl bg-base-100 border border-base-content/10 p-2.5">
                    <div className="text-base-content/60">Est. MRR</div>
                    <div className="text-base font-bold font-mono">${kpiSummary.mrrUsd}</div>
                  </div>
                  <div className="rounded-xl bg-base-100 border border-base-content/10 p-2.5">
                    <div className="text-base-content/60">Paid Active</div>
                    <div className="text-base font-bold font-mono">{kpiSummary.paidSubscribers}</div>
                  </div>
                  <div className="rounded-xl bg-base-100 border border-base-content/10 p-2.5">
                    <div className="text-base-content/60">AI Calls</div>
                    <div className="text-base font-bold font-mono">{kpiSummary.totalAiCalls}</div>
                  </div>
                  <div className="rounded-xl bg-base-100 border border-base-content/10 p-2.5">
                    <div className="text-base-content/60">AI Cost/Usr</div>
                    <div className="text-base font-bold font-mono">${kpiSummary.avgAiCostPerUserUsd}</div>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      <div className="alert bg-base-200 border border-base-content/10 text-xs text-base-content/70">
        <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
        <span>
          Supports Stripe (cards + UPI), signed StoreKit 2 / Google Play entitlement webhooks, promo codes, trials, purchase restoration, and unconditional DPDP/GDPR data exports.
        </span>
      </div>
    </div>
  );
}
