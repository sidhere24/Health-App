import { useMemo, useState } from 'react';
import { Copy, Link2, Share2 } from 'lucide-react';
import type {
  ConsumedState,
  DayOfWeek,
  MacroTargets,
  MealTemplate,
  PortionMultipliers,
  WeekPlan,
  WholeFood,
} from '../types/nutrition';
import { encodeShare } from '../utils/sharing';
import { computeSocialProfileMetrics, formatWhatsAppPlanText, formatWhatsAppStatus } from '../utils/social';
import { MEALS_BY_ID } from '../utils/nutrition';

interface SocialShareBarProps {
  weekPlan: WeekPlan;
  selectedDay: DayOfWeek;
  multipliers: PortionMultipliers;
  consumed: ConsumedState;
  targets: MacroTargets;
  foodsById: Record<string, WholeFood>;
  mealsById?: Record<string, MealTemplate>;
}

/**
 * WhatsApp-style social bar: one-line status, full plan text, and shareable URL hash,
 * all computed client-side from the active week plan.
 */
export function SocialShareBar({
  weekPlan,
  selectedDay,
  multipliers,
  consumed,
  targets,
  foodsById,
  mealsById = MEALS_BY_ID,
}: SocialShareBarProps) {
  const [copiedNote, setCopiedNote] = useState('');

  const metrics = useMemo(
    () =>
      computeSocialProfileMetrics(weekPlan, selectedDay, multipliers, consumed, foodsById, targets, mealsById),
    [weekPlan, selectedDay, multipliers, consumed, foodsById, targets, mealsById]
  );

  const statusText = formatWhatsAppStatus(metrics);
  const planText = formatWhatsAppPlanText(metrics, targets);

  const copyTo = async (text: string, note: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(note);
    } catch {
      setCopiedNote('Copy failed — try again.');
    }
  };

  const handleCopyShareLink = () => {
    const hash = encodeShare({ weekPlan, multipliers, consumed });
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
    void copyTo(`${baseUrl}#${hash}`, 'Shareable plan link copied — anyone opening it loads this plan!');
  };

  return (
    <div
      className="hp-card px-5 py-4"
      data-testid="social-share-bar"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <h4 className="font-display text-sm font-semibold text-slate-950 inline-flex items-center gap-2">
          <Share2 className="w-4 h-4 text-[#174d3b] shrink-0" />
          <span>Share Your Plan</span>
        </h4>
        <span
          className="text-xs text-slate-500 font-mono truncate max-w-full sm:max-w-md"
          title={statusText}
        >
          {statusText}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2" role="group" aria-label="WhatsApp share actions">
        <button
          type="button"
          onClick={() => void copyTo(planText, 'Plan copied for WhatsApp — paste and share!')}
          className="hp-btn-soft col-span-2 sm:col-span-1 lg:min-h-[36px] text-xs"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy for WhatsApp</span>
        </button>
        <button
          type="button"
          onClick={() => void copyTo(statusText, 'Status copied — paste it anywhere!')}
          className="hp-btn-secondary lg:min-h-[36px] text-xs"
        >
          <Copy className="w-3.5 h-3.5 text-slate-500" />
          <span>Copy status</span>
        </button>
        <button
          type="button"
          onClick={handleCopyShareLink}
          className="hp-btn-secondary lg:min-h-[36px] text-xs"
        >
          <Link2 className="w-3.5 h-3.5 text-[#174d3b]" />
          <span>Copy share link</span>
        </button>
      </div>
      {copiedNote && (
        <p role="status" aria-live="polite" className="mt-2.5 text-xs text-[#174d3b] font-medium">
          {copiedNote}
        </p>
      )}
    </div>
  );
}
