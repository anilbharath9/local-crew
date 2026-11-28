/**
 * Deterministic provider ranking utilities (Req 5.1).
 * Default weight hierarchy: eligibility > coverage > freshness > distance > availability > quality
 */

export interface RankingWeights {
  eligibility: number;
  coverage: number;
  freshness: number;
  distance: number;
  availability: number;
  quality: number;
}

export interface RankingConfig {
  weights: RankingWeights;
  sponsoredMultiplier: number;
}

export const DEFAULT_RANKING_CONFIG: RankingConfig = {
  weights: {
    eligibility: 0.30,
    coverage: 0.22,
    freshness: 0.16,
    distance: 0.14,
    availability: 0.10,
    quality: 0.08,
  },
  sponsoredMultiplier: 1.05,
};

export interface RankableCandidate {
  listingId: string;
  isEligible: boolean;
  coverageScore: number; // 0..1
  updatedAtMs: number;
  distanceKm: number | null;
  leadSlaMinutes: number | null;
  qualityScore?: number; // 0..1
  isSponsored?: boolean;
}

export interface RankedCandidate<T extends RankableCandidate> {
  candidate: T;
  rankScore: number;
}

const MS_PER_DAY = 86_400_000;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Compute deterministic rank score in [0, 1+] rounded to 6 decimal places.
 */
export function computeRankScore(
  candidate: RankableCandidate,
  referenceNowMs: number,
  config: RankingConfig = DEFAULT_RANKING_CONFIG,
): number {
  const { weights, sponsoredMultiplier } = config;

  const eligibility = candidate.isEligible ? 1 : 0;
  const coverage = clamp01(candidate.coverageScore);

  const ageDays = Math.max(0, (referenceNowMs - candidate.updatedAtMs) / MS_PER_DAY);
  const freshness = clamp01(1 / (1 + ageDays / 30));

  const distance =
    candidate.distanceKm !== null && candidate.distanceKm >= 0
      ? clamp01(1 / (1 + candidate.distanceKm / 10))
      : 0.5;

  const availability =
    candidate.leadSlaMinutes !== null && candidate.leadSlaMinutes > 0
      ? clamp01(1 / (1 + candidate.leadSlaMinutes / 60))
      : 0.5;

  const quality = clamp01(candidate.qualityScore ?? 0.5);

  const baseScore =
    weights.eligibility * eligibility +
    weights.coverage * coverage +
    weights.freshness * freshness +
    weights.distance * distance +
    weights.availability * availability +
    weights.quality * quality;

  const finalScore = candidate.isSponsored ? baseScore * sponsoredMultiplier : baseScore;
  return Math.round(finalScore * 1_000_000) / 1_000_000;
}

/**
 * Deterministically rank candidates by rankScore DESC, then listingId ASC as tie-breaker.
 */
export function rankProviders<T extends RankableCandidate>(
  candidates: readonly T[],
  referenceNowMs: number,
  config: RankingConfig = DEFAULT_RANKING_CONFIG,
): Array<RankedCandidate<T>> {
  const scored = candidates.map((candidate) => ({
    candidate,
    rankScore: computeRankScore(candidate, referenceNowMs, config),
  }));

  scored.sort((a, b) => {
    if (b.rankScore !== a.rankScore) {
      return b.rankScore - a.rankScore;
    }
    return a.candidate.listingId.localeCompare(b.candidate.listingId);
  });

  return scored;
}

export interface SearchCursorPayload {
  rankScore: number;
  listingId: string;
}

export function encodeSearchCursor(payload: SearchCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeSearchCursor(cursor: string): SearchCursorPayload | null {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as Partial<SearchCursorPayload>;
    if (
      typeof parsed.rankScore !== 'number' ||
      !Number.isFinite(parsed.rankScore) ||
      typeof parsed.listingId !== 'string' ||
      parsed.listingId.length === 0
    ) {
      return null;
    }
    return { rankScore: parsed.rankScore, listingId: parsed.listingId };
  } catch {
    return null;
  }
}
