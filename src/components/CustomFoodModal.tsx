import { useState } from 'react';
import { REGIONS } from '../data/regions';
import type { HormonalPathway, LocationId, MarketChannel, WholeFood } from '../types/nutrition';
import { sanitizeExternalUrl } from '../utils/links';
import { ModalShell } from './ui/ModalShell';

interface CustomFoodModalProps {
  isOpen: boolean;
  locationId: LocationId;
  onAddFood: (food: WholeFood, customUrl?: string) => void;
  onClose: () => void;
}

const PATHWAYS: HormonalPathway[] = [
  'Testosterone & Steroidogenesis',
  'Nitric Oxide & Vascular Flow',
  'Sperm Quality & Zinc/Selenium',
  'Cortisol & Stress Recovery',
];

const CHANNELS: MarketChannel[] = [
  'Rythu Bazaar · Produce',
  'Begum Bazaar · Seeds & Grains',
  'Local Poultry, Fish & Butcher',
  'Dairy & Eggs',
];

export function CustomFoodModal({
  isOpen,
  locationId,
  onAddFood,
  onClose,
}: CustomFoodModalProps) {
  const region = REGIONS[locationId] ?? REGIONS.hyderabad;

  const [name, setName] = useState('');
  const [localName, setLocalName] = useState('');
  const [marketChannel, setMarketChannel] = useState<MarketChannel>('Rythu Bazaar · Produce');
  const [pricePer100g, setPricePer100g] = useState('15');
  const [proteinG, setProteinG] = useState('12');
  const [carbsG, setCarbsG] = useState('10');
  const [fatG, setFatG] = useState('5');
  const [zincMg, setZincMg] = useState('1.5');
  const [magnesiumMg, setMagnesiumMg] = useState('45');
  const [nitratesMg, setNitratesMg] = useState('20');
  const [pathway, setPathway] = useState<HormonalPathway>('Testosterone & Steroidogenesis');
  const [sourceNote, setSourceNote] = useState('');
  const [mechanism, setMechanism] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Ingredient name is required.');
      return;
    }

    const p = Math.max(0, Number(proteinG) || 0);
    const c = Math.max(0, Number(carbsG) || 0);
    const f = Math.max(0, Number(fatG) || 0);
    const price = Math.max(0, Number(pricePer100g) || 0);

    const trimmedUrl = customUrl.trim();
    let validatedUrl: string | undefined;
    if (trimmedUrl) {
      const parsed = sanitizeExternalUrl(trimmedUrl);
      if (!parsed) {
        setError('Purchase / affiliate link must start with https:// or http://.');
        return;
      }
      validatedUrl = parsed;
    }

    const newFood: WholeFood = {
      id: `custom_${Date.now()}`,
      name: trimmedName,
      localName: localName.trim() || trimmedName,
      marketChannel,
      hyderabadSourceNote: sourceNote.trim() || `Local ${region.shortLabel} market`,
      pricePer100gInr: price,
      per100g: {
        calories: Math.round(p * 4 + c * 4 + f * 9),
        proteinG: p,
        carbsG: c,
        fatG: f,
        fiberG: 2,
        zincMg: Math.max(0, Number(zincMg) || 0),
        magnesiumMg: Math.max(0, Number(magnesiumMg) || 0),
        seleniumMcg: 5,
        nitratesMg: Math.max(0, Number(nitratesMg) || 0),
      },
      primaryPathway: pathway,
      bioactiveMechanism:
        mechanism.trim() || 'User-added local whole food supporting whole-body hormonal & metabolic health.',
      prepTip: 'Prep fresh or batch-portion to fit your daily macro targets.',
      isCustom: true,
    };

    onAddFood(newFood, validatedUrl);
    setName('');
    setLocalName('');
    setSourceNote('');
    setMechanism('');
    setCustomUrl('');
    setError(null);
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Add Local Whole Food & Link"
      subtitle={`${region.label} · Values per 100g`}
      titleId="custom-food-title"
      footer={
        <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
          <button type="button" onClick={onClose} className="hp-btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" form="custom-food-form" className="hp-btn-primary text-xs">
            Add Whole Food
          </button>
        </div>
      }
    >
      <form id="custom-food-form" onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
        {error && (
          <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block font-medium text-slate-700 mb-1.5">Ingredient Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Wild Sardines / Horse Gram"
              className="hp-input text-xs"
            />
          </label>

          <label className="block">
            <span className="block font-medium text-slate-700 mb-1.5">Local / Market Name</span>
            <input
              type="text"
              value={localName}
              onChange={(e) => setLocalName(e.target.value)}
              placeholder="e.g. Ulavalu / Mathi"
              className="hp-input text-xs"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block font-medium text-slate-700 mb-1.5">Local Market Channel</span>
            <select
              value={marketChannel}
              onChange={(e) => setMarketChannel(e.target.value as MarketChannel)}
              className="hp-input text-xs"
            >
              {CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {region.marketChannelLabels[ch]}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block font-medium text-slate-700 mb-1.5">
              Price per 100g ({region.currencySymbol})
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              value={pricePer100g}
              onChange={(e) => setPricePer100g(e.target.value)}
              className="hp-input font-mono tabular-nums text-xs"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {[
            { label: 'Protein (g)', val: proteinG, set: setProteinG },
            { label: 'Carbs (g)', val: carbsG, set: setCarbsG },
            { label: 'Fat (g)', val: fatG, set: setFatG },
            { label: 'Zinc (mg)', val: zincMg, set: setZincMg },
            { label: 'Mg (mg)', val: magnesiumMg, set: setMagnesiumMg },
            { label: 'NO3 (mg)', val: nitratesMg, set: setNitratesMg },
          ].map((field) => (
            <label key={field.label} className="block">
              <span className="block text-xs text-slate-600 mb-1 whitespace-nowrap">{field.label}</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min={0}
                value={field.val}
                onChange={(e) => field.set(e.target.value)}
                className="hp-input px-2 font-mono tabular-nums text-xs"
              />
            </label>
          ))}
        </div>

        <label className="block">
          <span className="block font-medium text-slate-700 mb-1.5">Primary Hormonal Pathway</span>
          <select
            value={pathway}
            onChange={(e) => setPathway(e.target.value as HormonalPathway)}
            className="hp-input text-xs"
          >
            {PATHWAYS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block font-medium text-slate-700 mb-1.5">
            Local Sourcing Note ({region.shortLabel})
          </span>
          <input
            type="text"
            value={sourceNote}
            onChange={(e) => setSourceNote(e.target.value)}
            placeholder="e.g. Available fresh at morning market or local co-op"
            className="hp-input text-xs"
          />
        </label>

        <label className="block">
          <span className="block font-medium text-slate-700 mb-1.5">
            Affiliate / Store Link URL (Optional)
          </span>
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://amzn.to/... or store product URL"
            className="hp-input font-mono text-xs"
          />
        </label>

      </form>
    </ModalShell>
  );
}
