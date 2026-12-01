export type CanonicalBiomarkerKey =
  | 'vitamin_d'
  | 'fasting_glucose'
  | 'total_testosterone'
  | 'hba1c'
  | 'ferritin'
  | 'tsh'
  | 'vitamin_b12'
  | 'hdl'
  | 'ldl'
  | 'triglycerides';

export interface BiomarkerReferenceSpec {
  key: CanonicalBiomarkerKey;
  label: string;
  canonicalUnit: string;
  optimalMin: number;
  optimalMax: number;
  borderlineLow?: number;
  borderlineHigh?: number;
}

export const BIOMARKER_SPECS: Record<CanonicalBiomarkerKey, BiomarkerReferenceSpec> = {
  vitamin_d: {
    key: 'vitamin_d',
    label: 'Vitamin D (25-OH)',
    canonicalUnit: 'ng/mL',
    optimalMin: 30,
    optimalMax: 80,
    borderlineLow: 20,
    borderlineHigh: 100,
  },
  fasting_glucose: {
    key: 'fasting_glucose',
    label: 'Fasting Glucose',
    canonicalUnit: 'mg/dL',
    optimalMin: 70,
    optimalMax: 99,
    borderlineLow: 65,
    borderlineHigh: 125,
  },
  total_testosterone: {
    key: 'total_testosterone',
    label: 'Total Testosterone',
    canonicalUnit: 'ng/dL',
    optimalMin: 350,
    optimalMax: 950,
    borderlineLow: 280,
    borderlineHigh: 1050,
  },
  hba1c: {
    key: 'hba1c',
    label: 'HbA1c',
    canonicalUnit: '%',
    optimalMin: 4.5,
    optimalMax: 5.6,
    borderlineHigh: 6.4,
  },
  ferritin: {
    key: 'ferritin',
    label: 'Serum Ferritin',
    canonicalUnit: 'ng/mL',
    optimalMin: 40,
    optimalMax: 250,
    borderlineLow: 20,
    borderlineHigh: 350,
  },
  tsh: {
    key: 'tsh',
    label: 'TSH (Thyroid)',
    canonicalUnit: 'mIU/L',
    optimalMin: 0.5,
    optimalMax: 3.5,
    borderlineLow: 0.35,
    borderlineHigh: 4.5,
  },
  vitamin_b12: {
    key: 'vitamin_b12',
    label: 'Vitamin B12',
    canonicalUnit: 'pg/mL',
    optimalMin: 350,
    optimalMax: 900,
    borderlineLow: 200,
  },
  hdl: {
    key: 'hdl',
    label: 'HDL Cholesterol',
    canonicalUnit: 'mg/dL',
    optimalMin: 45,
    optimalMax: 100,
    borderlineLow: 38,
  },
  ldl: {
    key: 'ldl',
    label: 'LDL Cholesterol',
    canonicalUnit: 'mg/dL',
    optimalMin: 50,
    optimalMax: 100,
    borderlineHigh: 129,
  },
  triglycerides: {
    key: 'triglycerides',
    label: 'Triglycerides',
    canonicalUnit: 'mg/dL',
    optimalMin: 40,
    optimalMax: 130,
    borderlineHigh: 150,
  },
};

export interface NormalizedBiomarkerReading {
  key: CanonicalBiomarkerKey | null;
  label: string;
  canonicalValue: number | null;
  canonicalUnit: string;
  educationalBand: 'optimal' | 'borderline' | 'attention' | 'info';
}

function matchBiomarkerKey(rawName: string): CanonicalBiomarkerKey | null {
  const n = rawName.toLowerCase();
  if (n.includes('vitamin d') || n.includes('25-oh') || n.includes('25(oh)')) return 'vitamin_d';
  if (n.includes('glucose')) return 'fasting_glucose';
  if (n.includes('testosterone') && !n.includes('free')) return 'total_testosterone';
  if (n.includes('hba1c') || n.includes('a1c')) return 'hba1c';
  if (n.includes('ferritin')) return 'ferritin';
  if (n.includes('tsh')) return 'tsh';
  if (n.includes('b12')) return 'vitamin_b12';
  if (n.includes('hdl')) return 'hdl';
  if (n.includes('ldl')) return 'ldl';
  if (n.includes('triglyceride')) return 'triglycerides';
  return null;
}

export function normalizeBiomarkerReading(input: {
  name: string;
  value: string | number;
  unit?: string;
}): NormalizedBiomarkerReading {
  const numeric =
    typeof input.value === 'number'
      ? input.value
      : Number(String(input.value).replace(/[^0-9.-]/g, ''));
  const key = matchBiomarkerKey(input.name);

  if (!key) {
    return {
      key: null,
      label: input.name.trim(),
      canonicalValue: Number.isFinite(numeric) ? numeric : null,
      canonicalUnit: input.unit?.trim() ?? '',
      educationalBand: 'info',
    };
  }

  const spec = BIOMARKER_SPECS[key];
  if (!Number.isFinite(numeric)) {
    return {
      key,
      label: spec.label,
      canonicalValue: null,
      canonicalUnit: spec.canonicalUnit,
      educationalBand: 'info',
    };
  }

  const unitLower = (input.unit ?? '').trim().toLowerCase();
  let canonical = numeric;

  if (key === 'vitamin_d' && unitLower.includes('nmol')) {
    canonical = numeric / 2.496;
  } else if (key === 'fasting_glucose' && unitLower.includes('mmol')) {
    canonical = numeric * 18.016;
  } else if (key === 'total_testosterone' && unitLower.includes('nmol')) {
    canonical = numeric * 28.84;
  } else if ((key === 'hdl' || key === 'ldl') && unitLower.includes('mmol')) {
    canonical = numeric * 38.67;
  } else if (key === 'triglycerides' && unitLower.includes('mmol')) {
    canonical = numeric * 88.57;
  }

  canonical = Math.round(canonical * 10) / 10;

  let educationalBand: 'optimal' | 'borderline' | 'attention' = 'optimal';
  if (canonical < spec.optimalMin) {
    educationalBand =
      spec.borderlineLow !== undefined && canonical >= spec.borderlineLow
        ? 'borderline'
        : 'attention';
  } else if (canonical > spec.optimalMax) {
    educationalBand =
      spec.borderlineHigh !== undefined && canonical <= spec.borderlineHigh
        ? 'borderline'
        : 'attention';
  }

  return {
    key,
    label: spec.label,
    canonicalValue: canonical,
    canonicalUnit: spec.canonicalUnit,
    educationalBand,
  };
}

export interface BiomarkerTrendPoint {
  dateLabel: string;
  value: number;
  band: 'optimal' | 'borderline' | 'attention' | 'info';
}

export interface BiomarkerTrendSeries {
  key: CanonicalBiomarkerKey;
  label: string;
  unit: string;
  optimalMin: number;
  optimalMax: number;
  points: BiomarkerTrendPoint[];
}

export function buildBiomarkerTrendSeries(
  entries: Array<{
    analyzedAt: string;
    markers: Array<{ name: string; value: string; unit?: string }>;
  }>
): BiomarkerTrendSeries[] {
  const byKey = new Map<CanonicalBiomarkerKey, BiomarkerTrendPoint[]>();
  const chronological = [...entries].sort((a, b) => a.analyzedAt.localeCompare(b.analyzedAt));

  for (const entry of chronological) {
    const dateLabel = entry.analyzedAt.slice(0, 10);
    for (const marker of entry.markers) {
      const normalized = normalizeBiomarkerReading(marker);
      if (!normalized.key || normalized.canonicalValue === null) continue;
      const list = byKey.get(normalized.key) ?? [];
      list.push({
        dateLabel,
        value: normalized.canonicalValue,
        band: normalized.educationalBand,
      });
      byKey.set(normalized.key, list);
    }
  }

  return Array.from(byKey.entries()).map(([key, points]) => {
    const spec = BIOMARKER_SPECS[key];
    return {
      key,
      label: spec.label,
      unit: spec.canonicalUnit,
      optimalMin: spec.optimalMin,
      optimalMax: spec.optimalMax,
      points,
    };
  });
}
