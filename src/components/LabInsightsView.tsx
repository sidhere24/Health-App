import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardList,
  Copy,
  FileText,
  FlaskConical,
  History,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { REGIONS } from '../data/regions';
import { buildBiomarkerTrendSeries } from '../../packages/domain/src/biomarkers';
import type {
  LabAiInsightReport,
  LabFileAttachment,
  LabHistoryEntry,
  LabMarkerStatus,
  UserProfile,
} from '../types/nutrition';
import {
  ALLOWED_LAB_MIME_TYPES,
  formatLabChecklistText,
  getRecommendedLabPanel,
  MAX_LAB_FILE_BYTES,
} from '../utils/labInsights';

interface LabInsightsViewProps {
  profile: UserProfile;
  savedReport: LabAiInsightReport | null;
  labHistory?: LabHistoryEntry[];
  aiConsentGranted: boolean;
  onSetAiConsent: (granted: boolean) => void;
  onReportGenerated: (report: LabAiInsightReport, sourceLabel?: string) => void;
  onSelectHistoryEntry?: (entry: LabHistoryEntry) => void;
  onDeleteHistoryEntry?: (entryId: string) => void;
  onJumpToNextWeek: () => void;
  onNotify?: (message: string) => void;
}

type LabSubScreen = 'upload' | 'tests' | 'insights';

const SAMPLE_LAB_TEXT =
  'Vitamin D (25-OH): 19 ng/mL (Low)\nSerum Ferritin: 29 ng/mL (Borderline low)\nHbA1c: 5.7%\nVitamin B12: 310 pg/mL\nFasting Triglycerides: 158 mg/dL\nHDL Cholesterol: 44 mg/dL';

const STATUS_STYLE: Record<LabMarkerStatus, { label: string; className: string }> = {
  optimal: { label: 'Optimal', className: 'text-teal-700 font-semibold' },
  borderline: { label: 'Borderline', className: 'text-amber-700 font-semibold' },
  attention: { label: 'Needs Review', className: 'text-red-700 font-semibold' },
  info: { label: 'Logged', className: 'text-slate-600 font-medium' },
};

export function LabInsightsView({
  profile,
  savedReport,
  labHistory = [],
  aiConsentGranted,
  onSetAiConsent,
  onReportGenerated,
  onSelectHistoryEntry,
  onDeleteHistoryEntry,
  onJumpToNextWeek,
  onNotify,
}: LabInsightsViewProps) {
  const [subScreen, setSubScreen] = useState<LabSubScreen>(savedReport ? 'insights' : 'upload');
  const [pastedResults, setPastedResults] = useState('');
  const [symptomsOrGoals, setSymptomsOrGoals] = useState('');
  const [fileAttachment, setFileAttachment] = useState<LabFileAttachment | null>(null);
  const [selectedTestIds, setSelectedTestIds] = useState<Record<string, boolean>>({});
  const [loadingMode, setLoadingMode] = useState<'analyze_results' | 'suggest_tests' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiServerUnavailable, setAiServerUnavailable] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const region = REGIONS[profile.locationId] ?? REGIONS.hyderabad;

  const baselineTests = useMemo(
    () => getRecommendedLabPanel(profile, symptomsOrGoals),
    [profile, symptomsOrGoals]
  );

  const biomarkerTrends = useMemo(
    () =>
      buildBiomarkerTrendSeries(
        labHistory.map((entry) => ({
          analyzedAt: entry.analyzedAt,
          markers: entry.report.extractedMarkers ?? [],
        }))
      ),
    [labHistory]
  );

  const displayedTests =
    savedReport && savedReport.recommendedTests.length > 0
      ? savedReport.recommendedTests
      : baselineTests;

  const selectedCount = displayedTests.filter((t) => selectedTestIds[t.id]).length;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_LAB_MIME_TYPES.has(file.type)) {
      setErrorMsg('Please upload a PNG, JPG, WEBP photo or PDF lab report.');
      return;
    }
    if (file.size > MAX_LAB_FILE_BYTES) {
      setErrorMsg('File exceeds 4 MB limit. Please upload a smaller image or PDF.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setFileAttachment({
        fileName: file.name,
        mimeType: file.type,
        dataBase64: base64,
      });
    };
    reader.onerror = () => {
      setErrorMsg('Could not read the selected file. Please try another file or paste values.');
    };
    reader.readAsDataURL(file);
  };

  const runGeminiLabRequest = async (mode: 'analyze_results' | 'suggest_tests') => {
    setErrorMsg(null);
    if (!aiConsentGranted) {
      setErrorMsg(
        'Please enable External AI Processing consent first before sending lab inputs to Gemini AI.'
      );
      return;
    }
    if (mode === 'analyze_results' && !pastedResults.trim() && !fileAttachment) {
      setErrorMsg('Upload a lab photo/PDF or paste your test values first — or click "Suggest Tests for Me".');
      return;
    }

    setLoadingMode(mode);
    try {
      const res = await fetch('/api/ai/lab-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          pastedResults: pastedResults.trim(),
          symptomsOrGoals: symptomsOrGoals.trim(),
          fileAttachment,
          profile: {
            sex: profile.sex ?? 'neutral',
            age: profile.age,
            weightKg: profile.weightKg,
            heightCm: profile.heightCm,
            diet: profile.diet ?? 'non-veg',
            goal: profile.goal,
            locationLabel: region.label,
            excludedAllergens: profile.excludedAllergens ?? [],
          },
        }),
      });

      const data = (await res.json()) as { report?: LabAiInsightReport; error?: string };
      if (!res.ok || !data.report) {
        const msg = data.error ?? 'Could not generate Gemini lab insights right now.';
        setErrorMsg(msg);
        if (msg.includes('GEMINI_API_KEY') || msg.includes('not configured')) {
          setAiServerUnavailable(true);
        }
        return;
      }

      const sourceLabel =
        mode === 'suggest_tests'
          ? 'Personalized Test Panel'
          : fileAttachment
            ? fileAttachment.fileName
            : 'Pasted Lab Values';

      onReportGenerated(data.report, sourceLabel);
      setSubScreen(mode === 'suggest_tests' ? 'tests' : 'insights');
      onNotify?.(
        mode === 'suggest_tests'
          ? 'Gemini personalized your recommended lab tests'
          : 'Gemini analyzed your lab results and food priorities'
      );
    } catch {
      setErrorMsg('Network error reaching the Gemini AI lab advisor. Please try again.');
    } finally {
      setLoadingMode(null);
    }
  };

  const handleCopyChecklist = async () => {
    const text = formatLabChecklistText(displayedTests, selectedTestIds, profile);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedChecklist(true);
      window.setTimeout(() => setCopiedChecklist(false), 2000);
      onNotify?.('Copied lab test checklist for your doctor or diagnostic center');
    }
  };

  return (
    <div className="space-y-5">
      {aiServerUnavailable && (
        <div
          role="note"
          className="hp-card bg-amber-50/70 border-amber-300/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs sm:text-sm text-amber-950 leading-snug">
              <strong className="font-semibold">AI features unavailable:</strong> Gemini AI is not
              configured on this server (missing GEMINI_API_KEY). Upload and manual entry still
              work — AI analysis will be available once the server key is set.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiServerUnavailable(false)}
            className="self-end sm:self-center px-3 py-1.5 min-h-[44px] lg:min-h-[34px] text-xs font-semibold text-amber-900 hover:bg-amber-100/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header + 3-Screen Non-Scrolling Switcher */}
      <div className="hp-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Gemini AI Nutrition & Biomarker Guide · {profile.age} yrs · {region.shortLabel}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-950 mt-0.5 text-balance">
              Lab Test Analyzer & Smart Test Advisor
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Educational nutrition guidance · Not medical diagnosis
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Lab test advisor screens"
          className="grid grid-cols-3 p-1 bg-slate-200/60 border border-slate-900/[0.06] rounded-[11px] gap-1"
        >
          {[
            { id: 'upload' as const, label: '1. Upload Results', mobileLabel: '1. Upload' },
            {
              id: 'tests' as const,
              label: `2. Suggested Tests (${displayedTests.length})`,
              mobileLabel: `2. Tests (${displayedTests.length})`,
            },
            { id: 'insights' as const, label: '3. AI Food Plan', mobileLabel: '3. AI Plan' },
          ].map((tab) => {
            const active = subScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubScreen(tab.id)}
                className={`py-2 px-2 min-h-[44px] lg:min-h-[36px] text-xs sm:text-[13px] rounded-[8px] transition-all duration-150 whitespace-nowrap truncate ${
                  active
                    ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
                    : 'text-slate-600 font-medium hover:text-slate-950'
                }`}
              >
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 px-4 py-3 bg-amber-50/80 border border-amber-300/60 rounded-xl text-xs sm:text-sm text-amber-950"
        >
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Screen 1: Upload Results or Paste Values */}
      {subScreen === 'upload' && (
        <section
          aria-label="Upload or paste lab test results"
          className="hp-card p-5 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* File Upload Box */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Upload Blood / Lab Report Photo or PDF (Optional)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
                id="lab-report-upload"
              />
              <div className="border border-dashed border-slate-300 hover:border-[#174d3b]/50 rounded-xl p-6 text-center bg-slate-50/60 transition-colors space-y-2.5">
                <Upload className="w-6 h-6 text-[#174d3b] mx-auto" />
                {fileAttachment ? (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-950 truncate">
                      {fileAttachment.fileName}
                    </p>
                    <p className="text-xs text-[#174d3b] font-medium">
                      Ready to analyze with Gemini AI ({fileAttachment.mimeType})
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFileAttachment(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="hp-btn-secondary px-3 text-xs lg:min-h-[34px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove File</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-medium text-slate-900">
                      Attach PNG, JPG, WEBP, or PDF (max 4 MB)
                    </p>
                    <p className="text-xs text-slate-500">
                      Files are analyzed in memory on the server and never written to disk.
                    </p>
                    <label
                      htmlFor="lab-report-upload"
                      className="hp-btn-secondary px-4 text-xs cursor-pointer lg:min-h-[36px] mt-1"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#174d3b]" />
                      <span>Choose Lab Report</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            {/* Paste Values & Focus */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="lab-pasted-text"
                  className="text-xs font-medium text-slate-700"
                >
                  Or Paste Key Lab Numbers
                </label>
                <button
                  type="button"
                  onClick={() => setPastedResults(SAMPLE_LAB_TEXT)}
                  className="inline-flex items-center px-2 -mr-2 min-h-[44px] lg:min-h-[28px] text-xs font-medium text-[#174d3b] hover:text-[#113b2d] underline underline-offset-2 whitespace-nowrap"
                >
                  Try Sample Lab Values
                </button>
              </div>
              <textarea
                id="lab-pasted-text"
                rows={4}
                value={pastedResults}
                onChange={(e) => setPastedResults(e.target.value)}
                placeholder="Example: Vitamin D 19 ng/mL, Ferritin 28 ng/mL, HbA1c 5.7%, Vitamin B12 310 pg/mL..."
                className="hp-input py-2.5 text-sm leading-relaxed"
              />

              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  Symptoms or Goals (Optional)
                </span>
                <input
                  type="text"
                  value={symptomsOrGoals}
                  onChange={(e) => setSymptomsOrGoals(e.target.value)}
                  placeholder="e.g., afternoon fatigue, slow workout recovery, hair thinning, energy"
                  className="hp-input text-sm"
                />
              </label>
            </div>
          </div>

          {/* Explicit External AI Processing Consent */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50/90 border border-slate-900/[0.08] cursor-pointer">
            <input
              type="checkbox"
              checked={aiConsentGranted}
              onChange={(e) => {
                onSetAiConsent(e.target.checked);
                if (e.target.checked) setErrorMsg(null);
              }}
              className="mt-0.5 w-5 h-5 rounded accent-[#174d3b] shrink-0 cursor-pointer"
            />
            <div className="space-y-0.5 text-xs leading-relaxed">
              <span className="font-semibold text-slate-950 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#174d3b] shrink-0" />
                <span>External AI Processing Consent</span>
              </span>
              <span className="block text-slate-600">
                I consent to sending my uploaded lab file or pasted values to Gemini AI for educational nutrition insights (never written to disk). Offline baseline test suggestions work without consent.
              </span>
            </div>
          </label>

          <div className="pt-4 border-t border-slate-900/[0.06] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setSubScreen('tests')}
              className="hp-btn-secondary px-4 text-xs sm:text-[13px]"
            >
              <ClipboardList className="w-4 h-4 text-[#174d3b]" />
              <span>Don’t Have Results? View Suggested Tests</span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </button>

            <button
              type="button"
              disabled={loadingMode !== null || !aiConsentGranted}
              onClick={() => runGeminiLabRequest('analyze_results')}
              className="hp-btn-primary px-5 text-xs sm:text-sm"
            >
              {loadingMode === 'analyze_results' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing with Gemini AI...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Analyze Results with Gemini AI</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Screen 2: Suggested Diagnostic Tests to Get a Clearer Picture */}
      {subScreen === 'tests' && (
        <section aria-label="Recommended lab tests" className="hp-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-950">
                Suggested Blood & Nutrient Tests for Your Profile
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Calibrated for {profile.sex ?? 'neutral'} · {profile.age} yrs ·{' '}
                {profile.diet ?? 'non-veg'}. Tap tests to build a checklist for your physician or
                diagnostic lab.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingMode !== null}
                onClick={() => runGeminiLabRequest('suggest_tests')}
                className="hp-btn-secondary px-3.5 text-xs lg:min-h-[36px]"
              >
                {loadingMode === 'suggest_tests' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#174d3b]" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#174d3b]" />
                )}
                <span>Personalize with Gemini AI</span>
              </button>

              <button
                type="button"
                onClick={handleCopyChecklist}
                className="hp-btn-primary px-3.5 text-xs lg:min-h-[36px]"
              >
                {copiedChecklist ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copiedChecklist
                    ? 'Copied Checklist'
                    : `Copy Checklist (${selectedCount > 0 ? selectedCount : displayedTests.length})`}
                </span>
              </button>
            </div>
          </div>

          {!aiConsentGranted && (
            <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-900/[0.07] text-xs text-slate-700 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={aiConsentGranted}
                onChange={(e) => {
                  onSetAiConsent(e.target.checked);
                  if (e.target.checked) setErrorMsg(null);
                }}
                className="w-4 h-4 rounded accent-[#174d3b] shrink-0 cursor-pointer"
              />
              <span>
                Enable External AI Processing consent to personalize tests with Gemini AI (baseline panel below works offline).
              </span>
            </label>
          )}

          <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl overflow-hidden">
            {displayedTests.map((test) => {
              const checked = Boolean(selectedTestIds[test.id]);
              return (
                <button
                  key={test.id}
                  type="button"
                  onClick={() =>
                    setSelectedTestIds((prev) => ({ ...prev, [test.id]: !prev[test.id] }))
                  }
                  className={`w-full text-left p-4 flex items-start gap-3 transition-colors ${
                    checked ? 'bg-slate-50/80' : 'bg-white hover:bg-slate-50/50'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#174d3b] border-[#174d3b] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span
                        className={
                          test.priority === 'Core'
                            ? 'text-[#174d3b] font-semibold'
                            : 'text-slate-700 font-medium'
                        }
                      >
                        {test.priority}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>{test.category}</span>
                      {test.fastingRequired && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-amber-700 font-medium">Fasting Draw</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-950 mt-0.5">{test.testName}</p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {test.whyRecommended}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-900/[0.06] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSubScreen('upload')}
              className="text-xs font-medium text-slate-600 hover:text-slate-950 min-h-[44px] lg:min-h-[36px] px-2 transition-colors"
            >
              Back to Upload
            </button>
            <button
              type="button"
              onClick={() => setSubScreen('insights')}
              className="hp-btn-soft px-4 text-xs sm:text-[13px] lg:min-h-[38px]"
            >
              <span>Next: AI Food Plan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Screen 3: Gemini AI Action Plan & Food Adjustments */}
      {subScreen === 'insights' && (
        <section
          aria-label="Gemini AI lab nutrition action plan"
          className="hp-card p-5 sm:p-6 space-y-5"
        >
          {!savedReport ? (
            <div className="py-8 text-center space-y-3 max-w-md mx-auto">
              <FlaskConical className="w-8 h-8 text-[#174d3b] mx-auto" />
              <h3 className="font-display text-base font-semibold text-slate-950">
                No Gemini Lab Report Generated Yet
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Upload a blood test photo/PDF, paste your numbers, or ask Gemini AI to suggest a
                personalized baseline panel for your profile.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubScreen('upload')}
                  className="hp-btn-primary px-4 text-xs sm:text-[13px]"
                >
                  Upload or Paste Results
                </button>
                <button
                  type="button"
                  disabled={loadingMode !== null}
                  onClick={() => runGeminiLabRequest('suggest_tests')}
                  className="hp-btn-secondary px-4 text-xs sm:text-[13px]"
                >
                  {loadingMode === 'suggest_tests' ? 'Generating...' : 'Suggest Tests via Gemini AI'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#174d3b]">
                  Gemini AI Educational Summary
                </span>
                <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
                  {savedReport.summary}
                </p>
              </div>

              {savedReport.extractedMarkers.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-700">Extracted Lab Markers</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedReport.extractedMarkers.map((marker, idx) => {
                      const st = STATUS_STYLE[marker.status] ?? STATUS_STYLE.info;
                      return (
                        <div
                          key={`${marker.name}-${idx}`}
                          className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-900/[0.06] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-950">{marker.name}</span>
                            <span className={st.className}>{st.label}</span>
                          </div>
                          <div className="font-mono tabular-nums text-base font-semibold text-slate-950">
                            {marker.value} {marker.unit}
                          </div>
                          <p className="text-xs text-slate-600 leading-snug">{marker.note}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {savedReport.priorityFoodFocus.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Whole-Food Priorities ({region.shortLabel})
                  </h4>
                  <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl overflow-hidden">
                    {savedReport.priorityFoodFocus.map((focus, idx) => (
                      <div
                        key={`${focus.foodOrNutrient}-${idx}`}
                        className="p-4 bg-white space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-950 text-sm">
                            {focus.foodOrNutrient}
                          </span>
                          <span className="text-[#174d3b] font-medium capitalize">
                            Best at {focus.suggestedMealSlot}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{focus.whyItHelps}</p>
                        {focus.localFoodExamples.length > 0 && (
                          <p className="text-xs text-slate-700 font-medium pt-0.5">
                            Local foods: {focus.localFoodExamples.join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {savedReport.nextWeekAdjustments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Recommended Tweaks for Next Week
                  </h4>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pl-5">
                    {savedReport.nextWeekAdjustments.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-xs text-slate-500 pt-3 border-t border-slate-900/[0.06] leading-relaxed">
                {savedReport.medicalDisclaimer}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSubScreen('upload')}
                  className="hp-btn-secondary px-3.5 text-xs lg:min-h-[38px]"
                >
                  Analyze Another Report
                </button>
                <button
                  type="button"
                  onClick={onJumpToNextWeek}
                  className="hp-btn-primary px-4 text-xs sm:text-[13px] lg:min-h-[38px]"
                >
                  <span>Apply to Next Week Prep</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Normalized Longitudinal Biomarker Trends */}
      {biomarkerTrends.length > 0 && (
        <section
          aria-label="Longitudinal Biomarker Trends"
          className="hp-card p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm sm:text-base font-semibold text-slate-950">
                Normalized Biomarker Trends (SI ↔ US Units)
              </h3>
              <p className="text-xs text-slate-500">
                Historical lab markers converted into canonical reference units for educational wellness review.
              </p>
            </div>
            <span className="badge badge-outline badge-xs font-mono">Non-Diagnostic</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {biomarkerTrends.map((series) => {
              const latest = series.points[series.points.length - 1];
              const earliest = series.points[0];
              const delta =
                series.points.length > 1
                  ? Math.round((latest.value - earliest.value) * 10) / 10
                  : null;
              return (
                <div
                  key={series.key}
                  className="rounded-xl border border-slate-900/[0.08] bg-slate-50/70 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-950">{series.label}</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#174d3b]">
                      {latest.value} {series.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Ref band: {series.optimalMin}–{series.optimalMax} {series.unit}
                    </span>
                    {delta !== null && (
                      <span className="font-mono">
                        {delta > 0 ? `+${delta}` : delta} {series.unit} over {series.points.length} tests
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Persistent Local Lab History */}
      {labHistory.length > 0 && (
        <section
          aria-label="Saved Lab Analysis History"
          className="hp-card p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#174d3b] shrink-0" />
              <h3 className="font-display text-sm sm:text-base font-semibold text-slate-950">
                Saved Lab History ({labHistory.length})
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">Stored locally on this device</span>
          </div>

          <div className="divide-y divide-slate-900/[0.06] border border-slate-900/[0.07] rounded-xl overflow-hidden">
            {labHistory.map((entry) => {
              const isActive = savedReport?.id === entry.report.id;
              const dateLabel = (() => {
                try {
                  return new Date(entry.analyzedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                } catch {
                  return entry.analyzedAt;
                }
              })();

              return (
                <div
                  key={entry.id}
                  className={`p-3.5 flex items-center justify-between gap-3 ${
                    isActive ? 'bg-teal-50/40' : 'bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectHistoryEntry?.(entry);
                      setSubScreen('insights');
                    }}
                    className="flex-1 min-w-0 text-left min-h-[44px] flex flex-col justify-center"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-slate-950 truncate">
                        {entry.sourceLabel}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-500">{dateLabel}</span>
                      {isActive && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-[#174d3b] font-semibold">Viewing</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-0.5">
                      {entry.report.extractedMarkers.length > 0
                        ? `${entry.report.extractedMarkers.length} biomarkers · `
                        : ''}
                      {entry.report.summary}
                    </p>
                  </button>

                  {onDeleteHistoryEntry && (
                    <button
                      type="button"
                      onClick={() => onDeleteHistoryEntry(entry.id)}
                      aria-label={`Delete saved lab report from ${dateLabel}`}
                      className="inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
