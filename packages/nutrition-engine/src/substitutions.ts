export interface SubstitutableFood {
  id: string;
  name: string;
  localName: string;
  primaryPathway: string;
  per100g: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    zincMg: number;
    magnesiumMg: number;
    seleniumMcg: number;
    nitratesMg: number;
  };
}

export interface SmartSubstitutionMatch<T extends SubstitutableFood> {
  food: T;
  equivalentGrams: number;
  reason: string;
  score: number;
}

export function findSmartFoodSubstitutions<T extends SubstitutableFood>(
  target: T,
  catalog: T[],
  options: {
    baseGrams?: number;
    isSafe?: (candidate: T) => boolean;
    maxResults?: number;
  } = {}
): SmartSubstitutionMatch<T>[] {
  const baseGrams = Math.max(10, options.baseGrams ?? 100);
  const maxResults = options.maxResults ?? 4;
  const isProteinPrimary = target.per100g.proteinG >= 10;

  const targetAnchor = isProteinPrimary
    ? Math.max(1, target.per100g.proteinG)
    : Math.max(20, target.per100g.calories);

  const ranked: SmartSubstitutionMatch<T>[] = [];
  for (const candidate of catalog) {
    if (candidate.id === target.id) continue;
    if (options.isSafe && !options.isSafe(candidate)) continue;

    const candidateAnchor = isProteinPrimary
      ? candidate.per100g.proteinG
      : candidate.per100g.calories;
    if (candidateAnchor <= 0.5) continue;

    let score = 0;
    if (candidate.primaryPathway === target.primaryPathway) score += 35;
    if (isProteinPrimary && candidate.per100g.proteinG >= 8) score += 30;
    const calDiff = Math.abs(candidate.per100g.calories - target.per100g.calories);
    score += Math.max(0, 25 - calDiff / 12);

    const rawEqGrams = (baseGrams * targetAnchor) / candidateAnchor;
    const equivalentGrams = Math.max(15, Math.min(450, Math.round(rawEqGrams / 5) * 5));

    const reasonParts: string[] = [];
    if (candidate.primaryPathway === target.primaryPathway) {
      reasonParts.push('Same wellness pathway');
    }
    reasonParts.push(
      isProteinPrimary
        ? `${candidate.per100g.proteinG}g protein/100g`
        : `${Math.round(candidate.per100g.calories)} kcal/100g`
    );

    ranked.push({
      food: candidate,
      equivalentGrams,
      reason: reasonParts.join(' · '),
      score: Math.round(score),
    });
  }

  return ranked.sort((a, b) => b.score - a.score).slice(0, maxResults);
}
