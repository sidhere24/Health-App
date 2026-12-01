import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Minus,
  Pencil,
  Plus,
  Printer,
  Search,
  Share2,
  Users,
} from 'lucide-react';
import { REGIONS } from '../data/regions';
import type {
  AffiliateLinkConfig,
  LocationId,
  MarketChannel,
  MealTemplate,
  PortionMultipliers,
  WeekPlan,
  WholeFood,
} from '../types/nutrition';
import { buildIngredientPurchaseLink } from '../utils/links';
import { partitionGroceryByFulfillment } from '../utils/habits';
import {
  aggregateWeeklyGrocery,
  formatCurrency,
  formatGroceryShareText,
  MEALS_BY_ID,
} from '../utils/nutrition';

interface GroceryListViewProps {
  weekPlan: WeekPlan;
  multipliers: PortionMultipliers;
  locationId: LocationId;
  householdServings?: number;
  onChangeHouseholdServings?: (servings: number) => void;
  foodsById: Record<string, WholeFood>;
  mealsById?: Record<string, MealTemplate>;
  affiliateConfig: AffiliateLinkConfig;
  pantryChecked: Record<string, boolean>;
  onTogglePantryItem: (foodId: string) => void;
  onClearPantryChecked: () => void;
  onOpenAffiliateModal: (focusFoodId?: string) => void;
  onOpenLegalModal: () => void;
  onJumpToLabs?: () => void;
  onNotify?: (message: string) => void;
}

const MARKET_CHANNELS: Array<MarketChannel | 'all'> = [
  'all',
  'Rythu Bazaar · Produce',
  'Begum Bazaar · Seeds & Grains',
  'Local Poultry, Fish & Butcher',
  'Dairy & Eggs',
];

export function GroceryListView({
  weekPlan,
  multipliers,
  locationId,
  householdServings = 1,
  onChangeHouseholdServings,
  foodsById,
  mealsById = MEALS_BY_ID,
  affiliateConfig,
  pantryChecked,
  onTogglePantryItem,
  onClearPantryChecked,
  onOpenAffiliateModal,
  onOpenLegalModal,
  onJumpToLabs,
  onNotify,
}: GroceryListViewProps) {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<MarketChannel | 'all'>('all');
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [mobileSection, setMobileSection] = useState<'list' | 'summary'>('list');

  const region = REGIONS[locationId] ?? REGIONS.hyderabad;
  const servings = Math.max(1, Math.min(6, Math.round(householdServings || 1)));

  const summary = useMemo(
    () => aggregateWeeklyGrocery(weekPlan, multipliers, mealsById, foodsById, servings),
    [weekPlan, multipliers, mealsById, foodsById, servings]
  );

  const shareText = useMemo(
    () => formatGroceryShareText(summary.items, locationId, pantryChecked, servings),
    [summary.items, locationId, pantryChecked, servings]
  );

  const handleCopyList = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = shareText;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedJustNow(true);
      window.setTimeout(() => setCopiedJustNow(false), 2000);
      onNotify?.(`Copied ${servings}-person shopping list to clipboard`);
    } else {
      onNotify?.('Unable to copy automatically — try Print Sheet or Export CSV');
    }
  };

  const handleShareList = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `HydraPrep Weekly Grocery List (${region.shortLabel})`,
          text: shareText,
        });
        return;
      } catch {
        // User canceled or share unsupported; fall back to clipboard copy
      }
    }
    await handleCopyList();
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.items.filter((item) => {
      if (channelFilter !== 'all' && item.food.marketChannel !== channelFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.food.name.toLowerCase().includes(q) ||
        item.food.localName.toLowerCase().includes(q) ||
        item.food.hyderabadSourceNote.toLowerCase().includes(q)
      );
    });
  }, [summary.items, search, channelFilter]);

  const checkedCount = summary.items.filter((i) => pantryChecked[i.food.id]).length;
  const remainingCost = summary.items.reduce(
    (sum, item) => (pantryChecked[item.food.id] ? sum : sum + item.totalCostInr),
    0
  );

  const groupedChannels = MARKET_CHANNELS.filter((c): c is MarketChannel => c !== 'all').filter(
    (ch) => channelFilter === 'all' || channelFilter === ch
  );

  const { pantryOnline, freshLocal } = useMemo(
    () => partitionGroceryByFulfillment(summary.items),
    [summary.items]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Scaled for {servings} {servings === 1 ? 'person' : 'people'} · {region.localNote}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-950 mt-0.5 text-balance">
            {region.shortLabel} Weekly Market & Budget List
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full xl:w-auto print-hidden">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onChangeHouseholdServings && (
              <div
                aria-label="Household servings multiplier"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 min-h-[44px] lg:min-h-[36px] bg-white border border-slate-900/[0.09] rounded-[10px] shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-[#174d3b] shrink-0" />
                <span className="text-xs font-medium text-slate-500 whitespace-nowrap hidden sm:inline">
                  Household:
                </span>
                <button
                  type="button"
                  aria-label="Decrease grocery servings"
                  disabled={servings <= 1}
                  onClick={() => onChangeHouseholdServings(Math.max(1, servings - 1))}
                  className="w-11 h-11 lg:w-7 lg:h-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="min-w-[1.25rem] text-center text-xs font-mono tabular-nums font-semibold text-slate-950">
                  {servings}
                </span>
                <button
                  type="button"
                  aria-label="Increase grocery servings"
                  disabled={servings >= 6}
                  onClick={() => onChangeHouseholdServings(Math.min(6, servings + 1))}
                  className="w-11 h-11 lg:w-7 lg:h-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopyList}
              className="hp-btn-primary flex-1 sm:flex-none px-3.5 text-xs lg:min-h-[36px]"
            >
              {copiedJustNow ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedJustNow ? 'Copied List' : 'Copy List'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleShareList}
              className="hp-btn-secondary px-3 text-xs lg:min-h-[36px]"
            >
              <Share2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="hp-btn-secondary px-3 text-xs lg:min-h-[36px]"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAffiliateModal()}
              className="hp-btn-secondary px-3 text-xs lg:min-h-[36px]"
            >
              <Link2 className="w-3.5 h-3.5 text-[#174d3b] shrink-0" />
              <span className="sm:hidden">Store</span>
              <span className="hidden sm:inline">Preferred Store</span>
            </button>

            {checkedCount > 0 && (
              <button
                type="button"
                onClick={onClearPantryChecked}
                className="hp-btn-secondary col-span-3 sm:col-span-1 px-3 text-xs lg:min-h-[36px]"
              >
                Clear Checked ({checkedCount})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile 2-Tab Switcher: open directly into Shopping List without long scroll */}
      <div
        role="tablist"
        aria-label="Grocery screen switcher"
        className="lg:hidden grid grid-cols-2 p-1 bg-slate-200/60 border border-slate-900/[0.06] rounded-[11px] gap-1 print-hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileSection === 'list'}
          onClick={() => setMobileSection('list')}
          className={`py-2 min-h-[44px] text-xs rounded-[8px] transition-all duration-150 whitespace-nowrap ${
            mobileSection === 'list'
              ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
              : 'text-slate-600 font-medium hover:text-slate-950'
          }`}
        >
          Shopping List ({summary.items.length - checkedCount} left)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileSection === 'summary'}
          onClick={() => setMobileSection('summary')}
          className={`py-2 min-h-[44px] text-xs rounded-[8px] transition-all duration-150 whitespace-nowrap ${
            mobileSection === 'summary'
              ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
              : 'text-slate-600 font-medium hover:text-slate-950'
          }`}
        >
          Budget & Pantry
        </button>
      </div>

      {/* Cost Efficiency Strip */}
      <section
        aria-label="Weekly Budget Summary"
        className={`${mobileSection === 'summary' ? 'grid' : 'hidden lg:grid'} grid-cols-2 lg:grid-cols-4 gap-4`}
      >
        <div className="hp-card p-4 sm:p-5">
          <span className="text-[11px] font-medium text-slate-500">Weekly Market Total</span>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 mt-1">
            {formatCurrency(summary.totalWeeklyCostInr, locationId)}
          </p>
          <p className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            To buy: {formatCurrency(remainingCost, locationId)}
            {checkedCount > 0 &&
              ` (${formatCurrency(Math.max(0, summary.totalWeeklyCostInr - remainingCost), locationId)} stocked)`}
          </p>
        </div>

        <div className="hp-card p-4 sm:p-5">
          <span className="text-[11px] font-medium text-slate-500">Daily Average Spend</span>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#174d3b] mt-1">
            {formatCurrency(summary.dailyAverageCostInr, locationId)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Whole foods, zero supplements</p>
        </div>

        <div className="hp-card p-4 sm:p-5">
          <span className="text-[11px] font-medium text-slate-500">Weekly Protein Yield</span>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 mt-1">
            {summary.weeklyProteinG} g
          </p>
          <p className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            ~{Math.round(summary.weeklyProteinG / 7)} g/day average
          </p>
        </div>

        <div className="hp-card p-4 sm:p-5">
          <span className="text-[11px] font-medium text-slate-500">Cost per 100g Protein</span>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 mt-1">
            {formatCurrency(summary.costPer100gProteinInr, locationId)}
          </p>
          <p className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            {checkedCount}/{summary.items.length} ingredients stocked
          </p>
        </div>
      </section>

      {/* High-Intent Online Pantry Staples & Affiliate Disclosure */}
      <section
        aria-label="Shelf-Stable Pantry Essentials for Online Ordering"
        className={`${mobileSection === 'summary' ? 'block' : 'hidden lg:block'} hp-card p-5 space-y-3.5`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-950">
              Shelf-Stable Pantry Staples ({pantryOnline.length} Online-Ready · {freshLocal.length}{' '}
              Fresh Market)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Seeds, nuts, ghee, oils, and whole grains store well in bulk and convert cleanly via
              storefront links.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAffiliateModal()}
            className="inline-flex items-center min-h-[44px] lg:min-h-[28px] text-xs font-medium text-[#174d3b] hover:text-[#113b2d] underline-offset-2 hover:underline self-start sm:self-auto whitespace-nowrap"
          >
            Change Preferred Store
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {pantryOnline.slice(0, 6).map((item) => {
            const link = buildIngredientPurchaseLink(item.food, affiliateConfig);
            return (
              <a
                key={item.food.id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] bg-slate-50/70 hover:bg-slate-100/80 border border-slate-900/[0.06] hover:border-slate-900/[0.12] rounded-xl transition-colors"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-medium text-slate-950 truncate">
                    {item.food.name}
                  </span>
                  <span className="block text-[11px] font-mono tabular-nums text-slate-500">
                    {item.practicalQuantityLabel} · {formatCurrency(item.totalCostInr, locationId)}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#174d3b] whitespace-nowrap shrink-0">
                  <span>{link.sourceLabel}</span>
                  <ExternalLink className="w-3 h-3" />
                </span>
              </a>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-900/[0.06] text-[11px] text-slate-500 leading-relaxed">
          <p>
            Affiliate Disclosure: As an Amazon Associate I earn from qualifying purchases. Whole
            foods are selected strictly for micronutrient density and regional cost efficiency at
            zero extra cost to you.
          </p>
          <button
            type="button"
            onClick={onOpenLegalModal}
            className="inline-flex items-center min-h-[44px] lg:min-h-[28px] text-[#174d3b] hover:text-[#113b2d] font-medium underline underline-offset-2 whitespace-nowrap"
          >
            Privacy & Health Disclaimer
          </button>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div
        className={`${mobileSection === 'list' ? 'flex' : 'hidden lg:flex'} flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-3`}
      >
        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${region.shortLabel} ingredient or note...`}
            aria-label="Search grocery items"
            className="hp-input pl-9 text-xs"
          />
        </div>

        <div
          role="group"
          aria-label={`Filter by ${region.shortLabel} market channel`}
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5"
        >
          {MARKET_CHANNELS.map((channel) => {
            const active = channelFilter === channel;
            const label =
              channel === 'all' ? 'All Markets' : region.marketChannelLabels[channel];
            return (
              <button
                key={channel}
                type="button"
                onClick={() => setChannelFilter(channel)}
                aria-pressed={active}
                className={`px-3 py-1.5 min-h-[44px] lg:min-h-[34px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#174d3b] text-white border-[#174d3b]'
                    : 'bg-white text-slate-600 border-slate-900/[0.09] hover:text-slate-950 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Market Tables */}
      {filteredItems.length === 0 ? (
        <div
          className={`${mobileSection === 'list' ? 'block' : 'hidden lg:block'} hp-card p-10 text-center space-y-3`}
        >
          <p className="text-sm font-medium text-slate-800">
            No grocery items match "{search}".
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setChannelFilter('all');
            }}
            className="hp-btn-soft px-4 text-xs"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          className={`${mobileSection === 'list' ? 'space-y-5' : 'hidden lg:block lg:space-y-5'}`}
        >
          {groupedChannels.map((channel) => {
            const channelItems = filteredItems.filter(
              (item) => item.food.marketChannel === channel
            );
            if (channelItems.length === 0) return null;
            const channelTotal = channelItems.reduce((s, i) => s + i.totalCostInr, 0);
            const channelTitle = region.marketChannelLabels[channel];

            return (
              <section
                key={channel}
                aria-label={channelTitle}
                className="hp-card overflow-hidden"
              >
                <div className="flex items-center justify-between px-5 py-3 bg-slate-50/70 border-b border-slate-900/[0.06]">
                  <h3 className="font-display text-sm font-semibold text-slate-950">
                    {channelTitle}
                  </h3>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-800">
                    {formatCurrency(channelTotal, locationId)}
                  </span>
                </div>

                <div className="divide-y divide-slate-900/[0.06]">
                  {channelItems.map((item) => {
                    const isChecked = Boolean(pantryChecked[item.food.id]);
                    const link = buildIngredientPurchaseLink(item.food, affiliateConfig);
                    return (
                      <div
                        key={item.food.id}
                        className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => onTogglePantryItem(item.food.id)}
                            aria-pressed={isChecked}
                            aria-label={`Mark ${item.food.name} as ${isChecked ? 'needed' : 'bought'}`}
                            className="w-11 h-11 lg:w-8 lg:h-8 -ml-2 lg:ml-0 flex items-center justify-center shrink-0 rounded-lg group"
                          >
                            <span
                              className={`w-6 h-6 lg:w-7 lg:h-7 rounded-lg border flex items-center justify-center transition-all duration-150 ${
                                isChecked
                                  ? 'bg-[#174d3b] border-[#174d3b] text-white'
                                  : 'bg-white border-slate-300 text-transparent group-hover:border-[#174d3b]'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          </button>

                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium truncate ${
                                isChecked ? 'text-slate-400 line-through' : 'text-slate-950'
                              }`}
                            >
                              {item.food.name}{' '}
                              <span className="text-xs font-normal text-slate-500">
                                ({item.food.localName})
                              </span>
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {item.food.hyderabadSourceNote}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0 pl-10 sm:pl-0">
                          <span className="font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                            {item.practicalQuantityLabel}
                          </span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-slate-950 min-w-[3.5rem] text-right">
                            {formatCurrency(item.totalCostInr, locationId)}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              aria-label={`Buy ${item.food.name} (${link.sourceLabel})`}
                              className="hp-btn-soft px-3 text-xs min-h-[44px] lg:min-h-[30px]"
                            >
                              <span>{link.sourceLabel}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => onOpenAffiliateModal(item.food.id)}
                              aria-label={`Edit custom affiliate link for ${item.food.name}`}
                              title="Edit affiliate or store URL"
                              className="p-2 min-h-[44px] min-w-[44px] lg:min-h-[30px] lg:min-w-[30px] text-slate-500 hover:text-slate-950 bg-white hover:bg-slate-50 border border-slate-900/[0.09] rounded-lg flex items-center justify-center transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Next Screen Jump Bar */}
      {onJumpToLabs && (
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 print-hidden">
          <button
            type="button"
            onClick={() => setMobileSection(mobileSection === 'list' ? 'summary' : 'list')}
            className="lg:hidden hp-btn-secondary px-3.5 text-xs"
          >
            {mobileSection === 'list' ? 'View Budget & Pantry' : 'Back to Shopping List'}
          </button>
          <button
            type="button"
            onClick={onJumpToLabs}
            className="hp-btn-secondary flex-1 lg:flex-none px-4 text-xs sm:text-[13px] lg:min-h-[38px]"
          >
            <span>Next: Lab Tests AI</span>
            <ArrowRight className="w-4 h-4 text-[#174d3b]" />
          </button>
        </div>
      )}
    </div>
  );
}
