import { type ChangeEvent, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ModalShell } from './ui/ModalShell';

interface LegalComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  aiConsentGranted: boolean;
  onSetAiConsent: (granted: boolean) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClearAllData: () => void;
}

export function LegalComplianceModal({
  isOpen,
  onClose,
  aiConsentGranted,
  onSetAiConsent,
  onExportBackup,
  onImportBackup,
  onClearAllData,
}: LegalComplianceModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleClose = () => {
    setConfirmClear(false);
    setImportStatus(null);
    onClose();
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    setImportStatus(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = onImportBackup(content);
      setImportStatus(result);
    };
    reader.onerror = () => {
      setImportStatus({ ok: false, message: 'Could not read the selected JSON file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={handleClose}
      title="Privacy, AI Consent & Data Controls"
      titleId="legal-modal-title"
      icon={<ShieldCheck className="w-4 h-4 text-[#174d3b] shrink-0" />}
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="hp-btn-primary w-full sm:w-auto text-xs"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="p-5 space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
        {/* Explicit External AI Processing Consent */}
        <section className="p-4 rounded-xl bg-slate-50/90 border border-slate-900/[0.08] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#174d3b] shrink-0" />
                <h3 className="font-display text-sm font-semibold text-slate-950">
                  External AI Processing Consent
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Allow optional Gemini AI features (Snap-to-Log meal photos, AI voice parsing, lab report analysis, and AI local city plans) to send only your submitted input and profile context over HTTPS. Offline meal planning, grocery totals, and micronutrient calculations always run 100% locally without consent.
              </p>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white border border-slate-900/[0.08] cursor-pointer min-h-[44px]">
            <span className="text-xs font-semibold text-slate-900">
              {aiConsentGranted
                ? 'External Gemini AI enabled'
                : 'External Gemini AI paused (offline-only mode)'}
            </span>
            <input
              type="checkbox"
              checked={aiConsentGranted}
              onChange={(e) => onSetAiConsent(e.target.checked)}
              aria-label="Enable external Gemini AI processing"
              className="w-5 h-5 rounded accent-[#174d3b] shrink-0 cursor-pointer"
            />
          </label>
        </section>

        {/* Full Data Ownership: Export, Import, Clear */}
        <section className="p-4 rounded-xl bg-white border border-slate-900/[0.08] space-y-3">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-semibold text-slate-950">
              Your Data Ownership (Local Backup &amp; Reset)
            </h3>
            <p className="text-xs text-slate-600">
              Your profile, meal schedule, checkmarks, custom foods, and saved lab history live strictly in browser <code className="font-mono text-slate-800">localStorage</code>. Export a full JSON backup anytime or erase all local records immediately.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="sr-only"
            id="hydraprep-backup-import"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onExportBackup}
              className="hp-btn-secondary w-full text-xs"
            >
              <Download className="w-3.5 h-3.5 text-[#174d3b]" />
              <span>Export Full Backup (JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="hp-btn-secondary w-full text-xs"
            >
              <Upload className="w-3.5 h-3.5 text-[#174d3b]" />
              <span>Import Backup (JSON)</span>
            </button>
          </div>

          {importStatus && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-start gap-2 px-3 py-2.5 rounded-lg text-xs font-medium ${
                importStatus.ok
                  ? 'bg-teal-50 border border-teal-200 text-teal-900'
                  : 'bg-amber-50 border border-amber-200 text-amber-900'
              }`}
            >
              {importStatus.ok ? (
                <Check className="w-4 h-4 text-[#174d3b] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              )}
              <span>{importStatus.message}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-900/[0.06]">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center justify-center sm:justify-start gap-2 w-full sm:w-auto px-3.5 py-2 min-h-[44px] lg:min-h-[38px] text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200/80 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Local Data</span>
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-red-50/80 border border-red-200 space-y-2.5">
                <p className="text-xs font-medium text-red-950">
                  Erase your saved profile, meal logs, custom foods, and lab history from this device? Export a JSON backup first if you want a copy.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      onClearAllData();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Erase All Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="hp-btn-secondary text-xs lg:min-h-[36px]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="space-y-1.5">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            1. Educational Wellness Disclaimer
          </h3>
          <p>
            HydraPrep provides whole-food meal planning, macronutrient calculations, and micronutrient reference data for general fitness and nutritional education only. Dietary intake estimates are not lab-confirmed clinical results, medical advice, or a substitute for consultation with a qualified physician or registered dietitian.
          </p>
        </section>

        <section className="space-y-1.5 bg-slate-50 border border-slate-200/80 rounded-xl p-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            2. Affiliate &amp; Partner Disclosure
          </h3>
          <p className="font-medium text-slate-800">
            As an Amazon Associate I earn from qualifying purchases.
          </p>
          <p>
            Whole foods in HydraPrep are selected strictly on micronutrient density and regional cost efficiency. Storefront links help keep HydraPrep free with zero subscription paywalls and carry no extra cost to you.
          </p>
        </section>
      </div>
    </ModalShell>
  );
}
