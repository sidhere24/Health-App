import { type FormEvent, useMemo, useState } from 'react';
import { ExternalLink, Link2, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { REGIONS } from '../data/regions';
import { findSmartFoodSubstitutions } from '../../packages/nutrition-engine/src/substitutions';
import type {
  AffiliateLinkConfig,
  BiologicalSex,
  HormonalPathway,
  LocationId,
  MarketChannel,
  MealSlot,
  MealTemplate,
  WholeFood,
} from '../types/nutrition';
import type { SpoonacularSearchResult } from '../types/spoonacular';
import { buildIngredientPurchaseLink } from '../utils/links';
import { filterWholeFoods, formatCurrency, getInclusivePathwayLabel } from '../utils/nutrition';
import { recipeToMeal, type SpoonCharacterRecipeInfo } from '../utils/recipeImport';

interface FoodIndexViewProps {
  locationId: LocationId;
  sex?: BiologicalSex;
  foods: WholeFood[];
  affiliateConfig: AffiliateLinkConfig;
  onOpenAddFoodModal: () => void;
  onOpenAffiliateModal: (focusFoodId?: string) => void;
  onDeleteCustomFood: (foodId: string) => void;
  onAddMealToPlan?: (meal: MealTemplate, slot: MealSlot) => void;
}

const PATHWAYS: Array<HormonalPathway | 'all'> = [
  'all',
  'Testosterone & Steroidogenesis',
  'Nitric Oxide & Vascular Flow',
  'Sperm Quality & Zinc/Selenium',
  'Cortisol & Stress Recovery',
];

const MARKETS: Array<MarketChannel | 'all'> = [
  'all',
  'Rythu Bazaar · Produce',
  'Begum Bazaar · Seeds & Grains',
  'Local Poultry, Fish & Butcher',
  'Dairy & Eggs',
];

export function FoodIndexView({
  locationId,
  sex = 'neutral',
  foods,
  affiliateConfig,
  onOpenAddFoodModal,
  onOpenAffiliateModal,
  onDeleteCustomFood,
  onAddMealToPlan,
}: FoodIndexViewProps) {
  const [query, setQuery] = useState('');
  const [pathway, setPathway] = useState<HormonalPathway | 'all'>('all');
  const [market, setMarket] = useState<MarketChannel | 'all'>('all');

  const [sqQuery, setSqQuery] = useState('');
  const [sqResults, setSqResults] = useState<SpoonacularSearchResult[]>([]);
  const [sqLoading, setSqLoading] = useState(false);
  const [sqError, setSqError] = useState<string | null>(null);
  const [sqHasSearched, setSqHasSearched] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [addNote, setAddNote] = useState('');
  const [expandedSwapFoodId, setExpandedSwapFoodId] = useState<string | null>(null);

  const region = REGIONS[locationId] ?? REGIONS.hyderabad;

  const filtered = useMemo(
    () => filterWholeFoods(foods, query, pathway, market),
    [foods, query, pathway, market]
  );

  const handleSqSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = sqQuery.trim();
    if (!q) {
      setSqResults([]);
      setSqError(null);
      setSqHasSearched(false);
      return;
    }
    setSqLoading(true);
    setSqError(null);
    setSqHasSearched(true);
    try {
      const res = await fetch(`/api/spoonacular/search?query=${encodeURIComponent(q)}&number=12`);
      const data = (await res.json().catch(() => ({}))) as {
        results?: SpoonacularSearchResult[];
        error?: string;
      };
      if (!res.ok) {
        setSqError(data.error ?? 'Recipe search failed — check your connection or try a different query.');
        setSqResults([]);
        return;
      }
      setSqResults(Array.isArray(data.results) ? data.results : []);
    } catch {
      setSqError('Search failed — check your connection or try again.');
      setSqResults([]);
    } finally {
      setSqLoading(false);
    }
  };

  const handleImportRecipe = async (r: SpoonacularSearchResult) => {
    setAddingId(r.id);
    setAddNote('Loading recipe…');
    try {
      const res = await fetch(`/api/spoonacular/recipe/${r.id}/information`);
      const data = (await res.json().catch(() => ({}))) as SpoonCharacterRecipeInfo & {
        error?: string;
      };
      if (!res.ok) {
        setAddNote(data.error ?? 'Recipe load failed — try again.');
        return;
      }
      const meal = recipeToMeal(data, 'lunch');
      if (!meal) {
        setAddNote('No matching whole-food ingredients found for this recipe.');
        return;
      }
      onAddMealToPlan?.(meal, 'lunch');
      setAddNote(`Added "${meal.name}" to your Lunch plan.`);
      window.setTimeout(() => setAddNote(''), 4000);
    } catch {
      setAddNote('Recipe load failed — try again.');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {foods.length} Verified Whole Foods · {region.shortLabel} Pricing & Sourcing
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-950 mt-0.5 text-balance">
            {region.shortLabel} Whole-Food & Nutrition Index
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onOpenAffiliateModal()}
            className="hp-btn-secondary px-3.5 text-xs lg:min-h-[36px]"
          >
            <Link2 className="w-3.5 h-3.5 text-[#174d3b] shrink-0" />
            <span>Preferred Store</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddFoodModal}
            className="hp-btn-primary px-3.5 text-xs lg:min-h-[36px]"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Local Food</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="hp-card p-5 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search food, ${region.shortLabel} local name, or mechanism (e.g. Zinc, Nitrate)...`}
              aria-label={`Search ${region.shortLabel} whole foods`}
              className="hp-input pl-10 text-xs sm:text-sm"
            />
          </div>

          <select
            value={market}
            onChange={(e) => setMarket(e.target.value as MarketChannel | 'all')}
            aria-label={`Filter by ${region.shortLabel} market channel`}
            className="hp-input md:w-auto text-xs sm:text-sm"
          >
            {MARKETS.map((m) => (
              <option key={m} value={m}>
                {m === 'all' ? `All ${region.shortLabel} Markets` : region.marketChannelLabels[m]}
              </option>
            ))}
          </select>
        </div>

        <div
          role="group"
          aria-label="Filter by nutrition benefit"
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5"
        >
          {PATHWAYS.map((p) => {
            const active = pathway === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPathway(p)}
                aria-pressed={active}
                className={`px-3 py-1.5 min-h-[44px] lg:min-h-[34px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#174d3b] text-white border-[#174d3b]'
                    : 'bg-white text-slate-600 border-slate-900/[0.09] hover:text-slate-950 hover:bg-slate-50'
                }`}
              >
                {p === 'all' ? 'All Benefits' : getInclusivePathwayLabel(p, sex)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Spoonacular Recipe Search (Free Tier) */}
      <form className="hp-card p-5 space-y-3" onSubmit={handleSqSearch}>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={sqQuery}
              onChange={(e) => setSqQuery(e.target.value)}
              placeholder="Search Spoonacular recipes (e.g. 'egg bowl', 'grilled salmon', 'chickpea salad')..."
              aria-label="Search Spoonacular recipes"
              className="hp-input pl-9 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={sqLoading}
            className="hp-btn-secondary px-4 text-xs shrink-0"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-[#174d3b]" />
            <span>{sqLoading ? 'Searching…' : 'Search Recipes'}</span>
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Spoonacular database search (proxied by the server). Import matching recipes directly into
          your plan or open them on Spoonacular.
        </p>
        {addNote && (
          <p role="status" aria-live="polite" className="text-xs font-medium text-[#174d3b]">
            {addNote}
          </p>
        )}
        {sqError && (
          <p role="alert" className="text-xs text-red-700">
            {sqError}
          </p>
        )}
        {!sqLoading && !sqError && sqHasSearched && sqResults.length === 0 && (
          <p className="text-xs text-slate-500">
            No Spoonacular recipes found for "{sqQuery.trim()}". Try different words.
          </p>
        )}
        {sqResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {sqResults.map((r) => (
              <div
                key={r.id}
                className="border border-slate-900/[0.08] rounded-xl p-3.5 flex flex-col justify-between gap-3 hover:border-slate-900/[0.15] transition-colors"
              >
                <div>
                  <a
                    href={`https://spoonacular.com/recipes/${r.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-1.5 font-medium text-slate-950 hover:text-[#174d3b] text-sm leading-snug"
                  >
                    <span>{r.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                  </a>
                  <p className="text-xs text-slate-500 mt-1">
                    {r.readyInMinutes ? `${r.readyInMinutes} min` : 'Quick prep'}
                    {r.servings ? ` · ${r.servings} servings` : ''}
                    {r.nutrition?.calories ? ` · ${r.nutrition.calories} kcal` : ''}
                    {r.nutrition?.protein ? ` · ${r.nutrition.protein}g P` : ''}
                  </p>
                </div>
                {onAddMealToPlan && (
                  <button
                    type="button"
                    onClick={() => void handleImportRecipe(r)}
                    disabled={addingId === r.id}
                    className="hp-btn-soft px-3 text-xs lg:min-h-[34px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{addingId === r.id ? 'Adding…' : 'Add to Lunch Plan'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Showing {filtered.length} whole foods (values per 100g edible portion)</span>
      </div>

      {filtered.length === 0 ? (
        <div className="hp-card p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            No whole foods match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setPathway('all');
              setMarket('all');
            }}
            className="hp-btn-soft px-4 text-xs"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((food) => {
            const link = buildIngredientPurchaseLink(food, affiliateConfig);
            return (
              <article
                key={food.id}
                className="hp-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[#174d3b] font-semibold">
                      {getInclusivePathwayLabel(food.primaryPathway, sex)}
                      {food.isCustom && (
                        <span className="text-slate-500 font-normal"> · Custom Local</span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-950 whitespace-nowrap">
                      {formatCurrency(food.pricePer100gInr, locationId)} / 100g
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950">
                      {food.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {food.localName} · {region.marketChannelLabels[food.marketChannel]}
                    </p>
                  </div>

                  <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                    {food.bioactiveMechanism}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-900/[0.06]">
                  <div className="grid grid-cols-5 divide-x divide-slate-900/[0.06] text-center bg-slate-50/70 rounded-xl py-2.5 px-1">
                    <div>
                      <span className="block text-[11px] text-slate-500">Protein</span>
                      <span className="font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-slate-950">
                        {food.per100g.proteinG}g
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Fat</span>
                      <span className="font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-slate-950">
                        {food.per100g.fatG}g
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Zinc</span>
                      <span className="font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-slate-950">
                        {food.per100g.zincMg}mg
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Mg</span>
                      <span className="font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-slate-950">
                        {food.per100g.magnesiumMg}mg
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">NO3</span>
                      <span className="font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-slate-950">
                        {food.per100g.nitratesMg}mg
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      <span className="font-medium text-slate-800">
                        {region.shortLabel} Sourcing:
                      </span>{' '}
                      {food.hyderabadSourceNote}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800">Prep Tip:</span> {food.prepTip}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-900/[0.06]">
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      aria-label={`Buy ${food.name} (${link.sourceLabel})`}
                      className="hp-btn-soft px-3.5 text-xs lg:min-h-[34px]"
                    >
                      <span>
                        {link.isCustom ? 'Open Custom Link' : `Buy via ${link.sourceLabel}`}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSwapFoodId((prev) => (prev === food.id ? null : food.id))
                        }
                        className="hp-btn-secondary px-3 text-xs lg:min-h-[34px]"
                      >
                        <span>{expandedSwapFoodId === food.id ? 'Hide Swaps' : 'Smart Swaps'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenAffiliateModal(food.id)}
                        className="hp-btn-secondary px-3 text-xs lg:min-h-[34px]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Link</span>
                      </button>

                      {food.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomFood(food.id)}
                          aria-label={`Delete custom food ${food.name}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[44px] lg:min-h-[34px] text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200/80 rounded-[10px] transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {expandedSwapFoodId === food.id && (
                    <div className="mt-2 pt-2.5 border-t border-slate-900/[0.06] space-y-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Equivalent Substitutions (per 100g of {food.name})
                      </span>
                      <div className="grid grid-cols-1 gap-1.5">
                        {findSmartFoodSubstitutions(food, foods, { maxResults: 3 }).map((sub) => (
                          <div
                            key={sub.food.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-medium text-slate-900 truncate">
                              {sub.food.name}{' '}
                              <span className="text-slate-500 font-normal">({sub.reason})</span>
                            </span>
                            <span className="font-mono font-semibold text-[#174d3b] shrink-0">
                              ~{sub.equivalentGrams}g
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
