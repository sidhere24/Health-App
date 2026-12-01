import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  Globe2,
  HeartPulse,
  Laptop,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  COUNTRY_MARKET_CONFIGS,
  type HealthModuleId,
  mapLegacyLocationToCountry,
} from '../../../packages/domain/src/index';
import { REGIONS } from '../../data/regions';
import { useTheme } from '../../hooks/useTheme';
import type { AuthUserSummary } from '../../services/apiClient';
import type { LocationId, TextSizeMode, UserProfile } from '../../types/nutrition';

interface SettingsViewProps {
  profile: UserProfile;
  textSize: TextSizeMode;
  aiConsentGranted: boolean;
  authUser: AuthUserSummary | null;
  activeHealthModules: HealthModuleId[];
  onChangeLocation: (loc: LocationId) => void;
  onToggleHealthModule: (moduleId: HealthModuleId) => void;
  onToggleTextSize: () => void;
  onSetAiConsent: (granted: boolean) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => { ok: boolean; error?: string };
  onExportCloudArchive: () => Promise<void>;
  onDeleteCloudAccount: () => Promise<void>;
  onOpenAuthModal: () => void;
  onSignOut: () => Promise<void>;
  onClearLocalData: () => void;
  onNotify: (message: string) => void;
}

const HEALTH_MODULES: Array<{ id: HealthModuleId; label: string; desc: string }> = [
  {
    id: 'general_nutrition',
    label: 'General Nutrition',
    desc: 'Balanced calories, fiber, hydration & daily habit score',
  },
  {
    id: 'hormonal_vitality',
    label: 'Hormonal Vitality',
    desc: 'Zinc, magnesium, selenium, lipid floors & vascular nitrates',
  },
  {
    id: 'cycle_mineral_balance',
    label: 'Cycle & Mineral Balance',
    desc: 'Iron, calcium & gentle anti-inflammatory recovery meals',
  },
  {
    id: 'metabolic_stability',
    label: 'Metabolic Stability',
    desc: 'Steady glycemic complex carbs & post-meal fiber pairing',
  },
  {
    id: 'athletic_recovery',
    label: 'Athletic Recovery & Protein',
    desc: 'Protein distribution across slots & workout recovery prep',
  },
];

export function SettingsView({
  profile,
  textSize,
  aiConsentGranted,
  authUser,
  activeHealthModules,
  onChangeLocation,
  onToggleHealthModule,
  onToggleTextSize,
  onSetAiConsent,
  onExportBackup,
  onImportBackup,
  onExportCloudArchive,
  onDeleteCloudAccount,
  onOpenAuthModal,
  onSignOut,
  onClearLocalData,
  onNotify,
}: SettingsViewProps) {
  const { theme, resolved, setTheme } = useTheme();
  const [deleteStep, setDeleteStep] = useState<'idle' | 'confirm'>('idle');
  const [confirmText, setConfirmText] = useState('');
  const [busyDelete, setBusyDelete] = useState(false);

  const countryCode = mapLegacyLocationToCountry(profile.locationId);
  const market = COUNTRY_MARKET_CONFIGS[countryCode];

  const handleFileImport = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportBackup(text);
      if (res.ok) {
        onNotify('Backup restored cleanly.');
      } else {
        onNotify(res.error ?? 'Backup file could not be validated.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Account & Cloud Sync */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-primary" />
                <h2 className="font-display text-lg font-bold text-base-content">
                  Account &amp; Cross-Device Sync
                </h2>
              </div>
              {authUser ? (
                <p className="text-sm text-base-content/75">
                  Signed in as <strong>{authUser.displayName}</strong> ({authUser.email})
                </p>
              ) : (
                <p className="text-sm text-base-content/70">
                  Currently using Guest Mode on this browser. Sign in with Email OTP or password to sync across Web, iOS &amp; Android.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {authUser ? (
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="btn btn-outline btn-sm min-h-[40px]"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="btn btn-primary btn-sm min-h-[40px]"
                >
                  Sign In / Sync Guest Data
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Global Market & Appearance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-5 space-y-4">
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-primary" />
              <span>Country Market, Units &amp; RDI Standard</span>
            </h3>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-base-content/75">Active Region</span>
              <select
                value={profile.locationId}
                onChange={(e) => onChangeLocation(e.target.value as LocationId)}
                className="hp-input text-sm"
              >
                {Object.values(REGIONS).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-xl bg-base-100 border border-base-content/10 p-3.5 text-xs space-y-1 text-base-content/80">
              <div className="flex justify-between">
                <span>RDI Standard</span>
                <strong className="font-mono">{market.rdiStandard}</strong>
              </div>
              <div className="flex justify-between">
                <span>Currency</span>
                <strong className="font-mono">{market.currencyCode} ({market.currencySymbol})</strong>
              </div>
              <div className="flex justify-between">
                <span>Measurement System</span>
                <strong className="capitalize">{market.unitSystem}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-5 space-y-4">
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <Sun className="w-4 h-4 text-accent" />
              <span>Theme &amp; Accessibility</span>
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'light' as const, label: 'Light', icon: Sun },
                { id: 'dark' as const, label: 'Dark', icon: Moon },
                { id: 'system' as const, label: 'System', icon: Laptop },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTheme(opt.id)}
                    className={`btn btn-sm min-h-[44px] gap-1.5 ${
                      active ? 'btn-primary' : 'btn-outline'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-base-content/60">
              Active Organic Wellness theme: <strong className="capitalize">{resolved}</strong>
            </p>

            <div className="flex items-center justify-between rounded-xl bg-base-100 border border-base-content/10 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-primary" />
                <div>
                  <div className="text-xs font-semibold">Large Comfortable Text</div>
                  <div className="text-[11px] text-base-content/60">18px base font scale</div>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle large comfortable text"
                checked={textSize === 'large'}
                onChange={onToggleTextSize}
                className="toggle toggle-primary"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Configurable Health Modules */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-primary" />
              <span>Configurable Wellness Focus Modules</span>
            </h3>
            <p className="text-xs text-base-content/70">
              Tailor HydraPrep around general health, fitness, metabolic balance, or hormone focus without restricting your catalog.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {HEALTH_MODULES.map((mod) => {
              const enabled = activeHealthModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  aria-pressed={enabled}
                  onClick={() => onToggleHealthModule(mod.id)}
                  className={`text-left rounded-xl border p-3.5 transition-colors flex items-start justify-between gap-3 ${
                    enabled
                      ? 'border-primary bg-primary/8'
                      : 'border-base-content/10 bg-base-100 hover:border-primary/40'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-base-content">{mod.label}</div>
                    <div className="text-xs text-base-content/65 mt-0.5">{mod.desc}</div>
                  </div>
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      enabled ? 'text-primary' : 'text-base-content/25'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Consent, Data Portability (DPDP/GDPR) & Account Deletion */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 space-y-4">
          <h3 className="font-display text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span>Privacy, Consent &amp; Data Portability</span>
          </h3>

          <div className="flex items-center justify-between rounded-xl bg-base-100 border border-base-content/10 p-3.5 gap-3">
            <div>
              <div className="text-sm font-semibold">AI Meal, Photo, Voice &amp; Lab Processing Consent</div>
              <p className="text-xs text-base-content/65">
                Required before sending meal photos, voice transcripts, or optional lab text to Gemini AI. Never shares contact details.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Toggle AI processing consent"
              checked={aiConsentGranted}
              onChange={(e) => onSetAiConsent(e.target.checked)}
              className="toggle toggle-primary shrink-0"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={onExportBackup} className="btn btn-outline btn-sm min-h-[40px] gap-1.5">
              <Download className="w-3.5 h-3.5" />
              <span>Export Local JSON Backup</span>
            </button>

            <label className="btn btn-outline btn-sm min-h-[40px] gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON Backup</span>
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => handleFileImport(e.target.files?.[0])}
              />
            </label>

            {authUser && (
              <button
                type="button"
                onClick={() => void onExportCloudArchive()}
                className="btn btn-secondary btn-sm min-h-[40px] gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download DPDP / GDPR Account Archive</span>
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-base-content/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-error">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Reset local browser data or permanently delete your cloud account.</span>
            </div>

            {deleteStep === 'idle' ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClearLocalData}
                  className="btn btn-ghost btn-sm text-error min-h-[40px]"
                >
                  Reset Local Data
                </button>
                {authUser && (
                  <button
                    type="button"
                    onClick={() => setDeleteStep('confirm')}
                    className="btn btn-error btn-outline btn-sm min-h-[40px] gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Account</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder='Type DELETE'
                  className="hp-input max-w-[140px] text-xs"
                />
                <button
                  type="button"
                  disabled={confirmText !== 'DELETE' || busyDelete}
                  onClick={async () => {
                    setBusyDelete(true);
                    try {
                      await onDeleteCloudAccount();
                      setDeleteStep('idle');
                    } finally {
                      setBusyDelete(false);
                    }
                  }}
                  className="btn btn-error btn-sm min-h-[40px]"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteStep('idle');
                    setConfirmText('');
                  }}
                  className="btn btn-ghost btn-sm min-h-[40px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
