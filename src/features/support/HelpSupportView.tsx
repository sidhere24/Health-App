import {
  Calculator,
  Database,
  Download,
  HelpCircle,
  Lock,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

interface HelpSupportViewProps {
  onOpenLegalModal: () => void;
  onExportBackup: () => void;
  onJumpToSettings: () => void;
}

const FAQS = [
  {
    q: 'How are my daily calories, protein, and mineral targets calculated?',
    a: 'HydraPrep calculates BMR deterministically using the Mifflin-St Jeor equation combined with activity multipliers, hormone-safe dietary fat floors, and country-aware micronutrient benchmarks (ICMR-NIN for India, USDA/NIH for the US, and UK SACN). Generative AI never guesses final macro math.',
  },
  {
    q: 'What is the difference between Verified Catalog data and AI Estimates?',
    a: 'Curated local whole foods use traceable regional nutrition tables (IFCT, USDA FoodData Central, UK McCance & Widdowson). When you generate custom regional dishes via AI, HydraPrep labels them transparently as AI Estimates so you always know data provenance.',
  },
  {
    q: 'How is my lab report and voice/photo data kept private?',
    a: 'AI processing is strictly opt-in via explicit consent. Contact identifiers are stripped from AI prompts, and you can export all your personal data (DPDP / GDPR JSON portability) or permanently delete your account at any time in Settings.',
  },
  {
    q: 'Can I use HydraPrep offline on mobile and desktop?',
    a: 'Yes. Your active meal plan, logged meals, hydration counter, and grocery checklist stay cached locally and sync cleanly when you reconnect or sign in.',
  },
];

export function HelpSupportView({
  onOpenLegalModal,
  onExportBackup,
  onJumpToSettings,
}: HelpSupportViewProps) {
  return (
    <div className="space-y-6 max-w-4xl">
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 sm:p-6 space-y-2">
          <div className="flex items-center gap-2 text-primary text-xs font-semibold uppercase tracking-wider">
            <HelpCircle className="w-4 h-4" />
            <span>Help, Transparency &amp; Support</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold">
            How HydraPrep 2.0 Works
          </h2>
          <p className="text-sm text-base-content/75 max-w-2xl">
            Built for commercial reliability: deterministic nutrition calculations paired with optional, consent-gated AI assistance.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-5 space-y-2">
            <Calculator className="w-5 h-5 text-primary" />
            <h3 className="font-display text-sm font-bold">Deterministic Engine</h3>
            <p className="text-xs text-base-content/70 leading-relaxed">
              Every calorie, macro, mineral, and grocery quantity is summed strictly from ingredient weights — zero hallucinated macro math.
            </p>
          </div>
        </div>
        <div className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-5 space-y-2">
            <Sparkles className="w-5 h-5 text-accent" />
            <h3 className="font-display text-sm font-bold">Opt-In AI Coach</h3>
            <p className="text-xs text-base-content/70 leading-relaxed">
              Voice, photo meal scanning, regional planners, and lab educators always ask confirmation before changing your logs.
            </p>
          </div>
        </div>
        <div className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-5 space-y-2">
            <Lock className="w-5 h-5 text-success" />
            <h3 className="font-display text-sm font-bold">Full Data Ownership</h3>
            <p className="text-xs text-base-content/70 leading-relaxed">
              Export your complete JSON archive or permanently erase your account anytime under DPDP &amp; GDPR controls.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive FAQ Accordion */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 space-y-3">
          <h3 className="font-display text-base font-bold flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <span>Frequently Asked Questions</span>
          </h3>

          <div className="space-y-2">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="collapse collapse-arrow bg-base-100 border border-base-content/10 rounded-xl"
              >
                <summary className="collapse-title text-sm font-semibold">{item.q}</summary>
                <div className="collapse-content text-xs sm:text-sm text-base-content/75 leading-relaxed">
                  <p>{item.a}</p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Non-Diagnostic Medical Disclaimer & Quick Actions */}
      <div className="alert bg-base-200 border border-warning/30 text-xs sm:text-sm leading-relaxed">
        <ShieldAlert className="w-5 h-5 text-warning shrink-0" />
        <div className="space-y-1">
          <div className="font-semibold text-base-content">Educational Wellness Disclaimer</div>
          <p className="text-base-content/75">
            HydraPrep provides educational nutrition, meal planning, and wellness tracking information only. It is not a medical device and does not diagnose, treat, cure, or prevent any disease. Always review lab biomarkers and dietary changes with a qualified healthcare clinician.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={onExportBackup} className="btn btn-outline btn-sm min-h-[40px] gap-1.5">
          <Download className="w-3.5 h-3.5" />
          <span>Export My Backup</span>
        </button>
        <button type="button" onClick={onJumpToSettings} className="btn btn-outline btn-sm min-h-[40px]">
          Open Privacy &amp; Consent Settings
        </button>
        <button type="button" onClick={onOpenLegalModal} className="btn btn-ghost btn-sm min-h-[40px]">
          View Full Disclosures &amp; Affiliate Info
        </button>
      </div>
    </div>
  );
}
