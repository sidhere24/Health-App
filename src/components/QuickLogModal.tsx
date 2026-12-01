import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Mic,
  MicOff,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  DayOfWeek,
  MacroTargets,
  MealSlot,
  MealTemplate,
  UserProfile,
  WholeFood,
} from '../types/nutrition';
import {
  findBestMealForFoods,
  type PhotoFood,
} from '../utils/aiPhoto';
import { normalizeVoiceResponse } from '../utils/aiVoice';
import { computeMealNutrition } from '../utils/nutrition';
import {
  getSpeechAvailability,
  startVoiceSession,
  type VoiceSession,
} from '../utils/speech';
import { parseVoiceCommandClient, type VoiceCommand } from '../utils/voice';
import { ModalShell } from './ui/ModalShell';

interface QuickLogModalProps {
  isOpen: boolean;
  selectedDay: DayOfWeek;
  profile: UserProfile;
  targets: MacroTargets;
  foodsById: Record<string, WholeFood>;
  mealsById: Record<string, MealTemplate>;
  aiConsentGranted: boolean;
  onSetAiConsent: (granted: boolean) => void;
  onConfirmVoiceOrPhoto: (payload: {
    action: 'consume' | 'plan';
    day: DayOfWeek;
    slot: MealSlot;
    mealId?: string;
    note: string;
  }) => void;
  onClose: () => void;
}

const SLOT_OPTIONS: Array<{ id: MealSlot; label: string }> = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'snack', label: 'Pre-Training Snack' },
  { id: 'dinner', label: 'Dinner' },
];

const VOICE_EXAMPLES = [
  'Log overnight curd oats for breakfast',
  'I ate bangda mackerel for lunch',
  'Add herb-garlic chicken to dinner',
];

export function QuickLogModal({
  isOpen,
  selectedDay,
  profile,
  targets,
  foodsById,
  mealsById,
  aiConsentGranted,
  onSetAiConsent,
  onConfirmVoiceOrPhoto,
  onClose,
}: QuickLogModalProps) {
  const [mode, setMode] = useState<'voice' | 'photo'>('voice');
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceParsingAi, setVoiceParsingAi] = useState(false);
  const [parsedCommand, setParsedCommand] = useState<VoiceCommand | null>(null);
  const [targetSlot, setTargetSlot] = useState<MealSlot>('breakfast');
  const [voiceSource, setVoiceSource] = useState<'local' | 'ai'>('local');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Photo state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFoods, setPhotoFoods] = useState<PhotoFood[]>([]);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoSlot, setPhotoSlot] = useState<MealSlot>('lunch');

  const voiceSessionRef = useRef<VoiceSession | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const speechAvailable = useMemo(
    () => (typeof window !== 'undefined' ? getSpeechAvailability() === 'available' : false),
    []
  );

  useEffect(() => {
    if (!isOpen) {
      voiceSessionRef.current?.stop();
      voiceSessionRef.current = null;
      setListening(false);
      return;
    }
    setVoiceError(null);
    setPhotoError(null);
  }, [isOpen]);

  // Run instant offline parsing whenever transcript changes
  useEffect(() => {
    const trimmed = transcript.trim();
    if (!trimmed) {
      setParsedCommand(null);
      setVoiceError(null);
      return;
    }
    const local = parseVoiceCommandClient(trimmed, foodsById);
    setVoiceSource('local');
    if (local.action !== 'none') {
      setParsedCommand(local);
      if (local.slot) setTargetSlot(local.slot);
      setVoiceError(null);
    } else {
      setParsedCommand(null);
    }
  }, [transcript, foodsById]);

  const handleToggleMic = () => {
    if (listening) {
      voiceSessionRef.current?.stop();
      voiceSessionRef.current = null;
      setListening(false);
      return;
    }
    setVoiceError(null);
    const session = startVoiceSession((text, done) => {
      if (text) setTranscript(text);
      if (done) {
        setListening(false);
        voiceSessionRef.current = null;
      }
    });
    if (!session) {
      setVoiceError('Microphone speech recognition is not supported in this browser — type your meal below instead.');
      return;
    }
    voiceSessionRef.current = session;
    setListening(true);
  };

  const handleRefineWithGemini = async () => {
    const trimmed = transcript.trim();
    if (!trimmed) return;
    if (!aiConsentGranted) {
      setVoiceError('Please enable External AI Processing Consent below before sending text to Gemini AI.');
      return;
    }
    setVoiceParsingAi(true);
    setVoiceError(null);
    try {
      const res = await fetch('/api/ai/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          profile: {
            age: profile.age,
            weightKg: profile.weightKg,
            heightCm: profile.heightCm,
            sex: profile.sex,
            diet: profile.diet,
            locationId: profile.locationId,
          },
          targets,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVoiceError(data.error ?? 'Gemini voice parsing is currently unavailable.');
        return;
      }
      const normalized = normalizeVoiceResponse(JSON.stringify(data), mealsById);
      if (normalized.action === 'none') {
        setVoiceError('Could not match a meal from that phrase. Try naming an ingredient or meal slot.');
        return;
      }
      setVoiceSource('ai');
      setParsedCommand(normalized);
      const matchedMeal = normalized.mealId ? mealsById[normalized.mealId] : undefined;
      if (normalized.slot) setTargetSlot(normalized.slot);
      else if (matchedMeal) setTargetSlot(matchedMeal.slot);
    } catch {
      setVoiceError('Network error while contacting Gemini AI — local instant parsing still works offline.');
    } finally {
      setVoiceParsingAi(false);
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a PNG, JPG, or WEBP food photo.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setPhotoError('Photo exceeds 4.5 MB. Please pick a smaller image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoPreview(String(reader.result));
      setPhotoFoods([]);
      setPhotoNote(null);
      setPhotoError(null);
    };
    reader.onerror = () => setPhotoError('Could not read the selected photo.');
    reader.readAsDataURL(file);
  };

  const handleIdentifyPhoto = async () => {
    if (!photoPreview) return;
    if (!aiConsentGranted) {
      setPhotoError('Please enable External AI Processing Consent below before sending meal photos to Gemini AI.');
      return;
    }
    setPhotoLoading(true);
    setPhotoError(null);
    try {
      const res = await fetch('/api/ai/identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: photoPreview }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPhotoError(data.error ?? 'Gemini photo identification is unavailable on this server.');
        return;
      }
      const foods: PhotoFood[] = Array.isArray(data.foods) ? data.foods : [];
      setPhotoFoods(foods);
      setPhotoNote(typeof data.note === 'string' ? data.note : null);
      if (foods.length === 0) {
        setPhotoError('No whole foods could be identified clearly from this photo. Try a well-lit top-down shot.');
      }
    } catch {
      setPhotoError('Could not reach the photo identification server. Check your connection and try again.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const matchedVoiceMeal = parsedCommand?.mealId ? mealsById[parsedCommand.mealId] : undefined;
  const matchedVoiceNutrition = matchedVoiceMeal
    ? computeMealNutrition(matchedVoiceMeal, 1, foodsById)
    : null;

  const photoBestMeal = useMemo(
    () => (photoFoods.length > 0 ? findBestMealForFoods(photoFoods, mealsById, foodsById) : null),
    [photoFoods, mealsById, foodsById]
  );

  const photoBestNutrition = photoBestMeal
    ? computeMealNutrition(photoBestMeal.meal, 1, foodsById)
    : null;

  const handleConfirmVoice = () => {
    if (!parsedCommand || parsedCommand.action === 'none') return;
    onConfirmVoiceOrPhoto({
      action: parsedCommand.action,
      day: selectedDay,
      slot: targetSlot,
      mealId: parsedCommand.mealId,
      note:
        parsedCommand.note ??
        (matchedVoiceMeal
          ? `${parsedCommand.action === 'plan' ? 'Added' : 'Logged'} ${matchedVoiceMeal.name}`
          : `Updated ${targetSlot}`),
    });
    setTranscript('');
    setParsedCommand(null);
    onClose();
  };

  const handleConfirmPhoto = () => {
    if (!photoBestMeal) return;
    onConfirmVoiceOrPhoto({
      action: 'consume',
      day: selectedDay,
      slot: photoSlot,
      mealId: photoBestMeal.mealId,
      note: `Logged from photo: ${photoBestMeal.meal.name}`,
    });
    setPhotoPreview(null);
    setPhotoFoods([]);
    setPhotoNote(null);
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Log · Voice & Snap-to-Log"
      subtitle={`${selectedDay} · Review & confirm before logging`}
      titleId="quick-log-modal-title"
      icon={<Wand2 className="w-4 h-4 text-[#0d6e66] shrink-0" />}
      footer={
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="hp-btn-secondary px-4 text-xs">
            Cancel
          </button>
          {mode === 'voice' ? (
            <button
              type="button"
              disabled={!parsedCommand || parsedCommand.action === 'none'}
              onClick={handleConfirmVoice}
              className="hp-btn-primary flex-1 sm:flex-none px-4 text-xs"
            >
              <Check className="w-4 h-4" />
              <span>
                {parsedCommand?.action === 'plan'
                  ? 'Confirm & Swap Into Plan'
                  : 'Confirm & Mark Eaten'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!photoBestMeal}
              onClick={handleConfirmPhoto}
              className="hp-btn-primary flex-1 sm:flex-none px-4 text-xs"
            >
              <Check className="w-4 h-4" />
              <span>Confirm & Log Matched Meal</span>
            </button>
          )}
        </div>
      }
    >
      <div className="p-5 space-y-4">
        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Quick log input mode"
          className="grid grid-cols-2 p-1 bg-slate-200/60 border border-slate-900/[0.06] rounded-[11px] gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'voice'}
            onClick={() => setMode('voice')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs rounded-[8px] transition-all duration-150 ${
              mode === 'voice'
                ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
                : 'text-slate-600 font-medium hover:text-slate-950'
            }`}
          >
            <Mic className="w-3.5 h-3.5 text-[#0d6e66]" />
            <span>Voice & Text Log</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'photo'}
            onClick={() => setMode('photo')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs rounded-[8px] transition-all duration-150 ${
              mode === 'photo'
                ? 'bg-white text-slate-950 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05]'
                : 'text-slate-600 font-medium hover:text-slate-950'
            }`}
          >
            <Camera className="w-3.5 h-3.5 text-[#0d6e66]" />
            <span>Snap-to-Log Photo</span>
          </button>
        </div>

        {/* Voice / Natural Language Tab */}
        {mode === 'voice' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="quick-log-voice-input"
                  className="text-xs font-medium text-slate-700"
                >
                  Say or type what you ate (works offline)
                </label>
                {speechAvailable && (
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    aria-pressed={listening}
                    className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] lg:min-h-[32px] rounded-lg text-xs font-medium border transition-colors ${
                      listening
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-white text-slate-700 border-slate-900/[0.11] hover:bg-slate-50'
                    }`}
                  >
                    {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#0d6e66]" />}
                    <span>{listening ? 'Stop Mic' : 'Start Mic'}</span>
                  </button>
                )}
              </div>

              <input
                id="quick-log-voice-input"
                type="text"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder='e.g. "I ate overnight curd oats for breakfast"'
                className="hp-input text-sm"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {VOICE_EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setTranscript(example)}
                    className="px-2.5 py-1.5 min-h-[44px] lg:min-h-[30px] text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-900/[0.07] rounded-lg transition-colors text-left"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>

            {voiceError && (
              <p role="alert" className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                {voiceError}
              </p>
            )}

            {/* Confirmation Preview Card */}
            {parsedCommand && parsedCommand.action !== 'none' ? (
              <div className="border border-[#0d6e66]/25 bg-teal-50/40 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#0d6e66]">
                    {voiceSource === 'ai' ? 'Gemini AI Match' : 'Instant Offline Match'} · Ready to Confirm
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    {parsedCommand.action === 'plan' ? 'Swap into schedule' : 'Log as eaten'}
                  </span>
                </div>

                {matchedVoiceMeal ? (
                  <div className="space-y-1.5">
                    <p className="font-display text-sm sm:text-base font-semibold text-slate-950">
                      {matchedVoiceMeal.name}
                    </p>
                    {matchedVoiceNutrition && (
                      <p className="text-xs font-mono tabular-nums text-slate-600">
                        {matchedVoiceNutrition.calories} kcal · {matchedVoiceNutrition.proteinG}g P ·{' '}
                        {matchedVoiceNutrition.carbsG}g C · {matchedVoiceNutrition.fatG}g F
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Calculated from HydraPrep verified whole-food ingredient data.
                    </p>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-900">
                    {parsedCommand.note ?? `Mark ${targetSlot} as eaten on ${selectedDay}`}
                  </p>
                )}

                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Apply to {selectedDay} Meal Slot
                  </span>
                  <select
                    value={targetSlot}
                    onChange={(e) => setTargetSlot(e.target.value as MealSlot)}
                    className="hp-input text-xs"
                  >
                    {SLOT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : transcript.trim().length > 0 ? (
              <div className="border border-slate-900/[0.08] bg-slate-50/70 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-slate-600">
                  No direct local meal match yet. Try words like &ldquo;Log breakfast&rdquo; or let Gemini AI parse it.
                </p>
                <button
                  type="button"
                  disabled={voiceParsingAi}
                  onClick={() => void handleRefineWithGemini()}
                  className="hp-btn-soft px-3 text-xs shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{voiceParsingAi ? 'Parsing…' : 'Parse with Gemini AI'}</span>
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Snap-to-Log Photo Tab */}
        {mode === 'photo' && (
          <div className="space-y-4">
            <input
              ref={photoInputRef}
              id="quick-log-photo-input"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoFileChange}
              className="sr-only"
            />

            {!photoPreview ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/60 space-y-2.5">
                <Camera className="w-6 h-6 text-[#0d6e66] mx-auto" />
                <p className="text-sm font-medium text-slate-900">
                  Take a meal photo or choose from library
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Gemini Vision estimates visible whole foods and gram portions. You always review and confirm before logging.
                </p>
                <label
                  htmlFor="quick-log-photo-input"
                  className="hp-btn-secondary px-4 text-xs cursor-pointer mt-1"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0d6e66]" />
                  <span>Choose / Capture Photo</span>
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border border-slate-900/[0.08] bg-slate-100 max-h-48 flex items-center justify-center">
                  <img
                    src={photoPreview}
                    alt="Selected meal preview"
                    className="w-full max-h-48 object-cover"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="quick-log-photo-input"
                    className="hp-btn-secondary px-3 text-xs cursor-pointer"
                  >
                    Replace Photo
                  </label>
                  <button
                    type="button"
                    disabled={photoLoading}
                    onClick={() => void handleIdentifyPhoto()}
                    className="hp-btn-primary flex-1 sm:flex-none px-4 text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{photoLoading ? 'Identifying Ingredients…' : 'Identify Meal with Gemini AI'}</span>
                  </button>
                </div>
              </div>
            )}

            {photoError && (
              <p role="alert" className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                {photoError}
              </p>
            )}

            {photoFoods.length > 0 && (
              <div className="border border-slate-900/[0.08] rounded-xl p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-amber-700">
                    AI Vision Estimate · Adjust grams if needed
                  </span>
                </div>
                {photoNote && <p className="text-xs text-slate-600">{photoNote}</p>}

                <div className="space-y-2">
                  {photoFoods.map((item, idx) => (
                    <div key={`${item.name}-${idx}`} className="flex items-center justify-between gap-3">
                      <span className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                        {item.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={1500}
                          value={item.grams}
                          aria-label={`Estimated grams for ${item.name}`}
                          onChange={(e) => {
                            const nextGrams = Math.max(0, Number(e.target.value) || 0);
                            setPhotoFoods((prev) =>
                              prev.map((f, i) => (i === idx ? { ...f, grams: nextGrams } : f))
                            );
                          }}
                          className="hp-input w-20 px-2 py-1 text-right font-mono tabular-nums text-xs"
                        />
                        <span className="text-xs text-slate-500">g</span>
                      </div>
                    </div>
                  ))}
                </div>

                {photoBestMeal && (
                  <div className="pt-3 border-t border-slate-900/[0.06] space-y-2">
                    <p className="text-xs font-semibold text-[#0d6e66]">
                      Closest Verified Whole-Food Meal Match:
                    </p>
                    <p className="font-display text-sm font-semibold text-slate-950">
                      {photoBestMeal.meal.name}
                    </p>
                    {photoBestNutrition && (
                      <p className="text-xs font-mono tabular-nums text-slate-600">
                        {photoBestNutrition.calories} kcal · {photoBestNutrition.proteinG}g P ·{' '}
                        {photoBestNutrition.carbsG}g C · {photoBestNutrition.fatG}g F
                      </p>
                    )}
                    <label className="block pt-1">
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        Log to {selectedDay} Slot
                      </span>
                      <select
                        value={photoSlot}
                        onChange={(e) => setPhotoSlot(e.target.value as MealSlot)}
                        className="hp-input text-xs"
                      >
                        {SLOT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Explicit AI Processing Consent Control */}
        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/80 border border-slate-900/[0.07] cursor-pointer">
          <input
            type="checkbox"
            checked={aiConsentGranted}
            onChange={(e) => onSetAiConsent(e.target.checked)}
            className="mt-0.5 w-5 h-5 accent-[#0d6e66] rounded shrink-0"
          />
          <span className="text-xs text-slate-600 leading-relaxed">
            <strong className="text-slate-900 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0d6e66]" />
              External AI Processing Consent:
            </strong>{' '}
            Allow sending voice queries or meal photos to Gemini AI via our server proxy when requested. Offline meal matching always works without consent.
          </span>
        </label>
      </div>
    </ModalShell>
  );
}
