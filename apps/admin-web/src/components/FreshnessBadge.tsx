'use client';

const STALE_MS = 2 * 60 * 1000;

export function freshnessState(fetchedAt: string, nowMs = Date.now()) {
  const fetchedMs = Date.parse(fetchedAt);
  if (Number.isNaN(fetchedMs)) {
    return { stale: true, ageLabel: 'unknown', fetchedMs: NaN };
  }
  const ageMs = Math.max(0, nowMs - fetchedMs);
  const stale = ageMs > STALE_MS;
  const seconds = Math.floor(ageMs / 1000);
  const ageLabel =
    seconds < 60 ? `${seconds}s ago` : `${Math.floor(seconds / 60)}m ${seconds % 60}s ago`;
  return { stale, ageLabel, fetchedMs };
}

export function FreshnessBadge({ fetchedAt, nowMs }: { fetchedAt: string; nowMs?: number }) {
  const { stale, ageLabel } = freshnessState(fetchedAt, nowMs);
  return (
    <span className={`freshness ${stale ? 'stale' : 'fresh'}`} title={`fetched_at ${fetchedAt}`}>
      {stale ? 'stale' : 'live'} · {ageLabel}
    </span>
  );
}
