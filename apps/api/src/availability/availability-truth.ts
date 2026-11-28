import type {
  AvailabilitySource,
  AvailabilityStatus,
} from './entities/availability-snapshot.entity';

/** Server-enforced check-in freshness window (Req 12.2). Clients cannot override. */
export const CHECK_IN_FRESHNESS_MS = 15 * 60 * 1000;

/** Customer-facing truth labels including API-derived `stale` (Req 12.3, 12.4). */
export type AvailabilityTruthLabel = AvailabilityStatus | 'stale';

/**
 * Check-in snapshots older than 15 minutes must not surface as `available` (Req 12.2).
 * Freshness window is fixed server-side — callers cannot pass a custom TTL.
 */
export function resolveAvailabilityTruthLabel(
  status: AvailabilityStatus,
  source: AvailabilitySource,
  lastUpdatedAt: Date,
  now: Date = new Date(),
): { status: AvailabilityTruthLabel; isStale: boolean } {
  const ageMs = now.getTime() - lastUpdatedAt.getTime();
  const checkInStale = source === 'check_in' && ageMs > CHECK_IN_FRESHNESS_MS;

  if (checkInStale || source === 'stale') {
    return { status: 'stale', isStale: true };
  }

  return { status, isStale: false };
}
