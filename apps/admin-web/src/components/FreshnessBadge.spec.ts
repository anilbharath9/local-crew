import { describe, it, expect } from 'vitest';
import { freshnessState } from './FreshnessBadge';

describe('freshnessState (Task 94)', () => {
  it('marks metrics stale after 2 minutes', () => {
    const now = Date.parse('2026-11-27T14:00:00.000Z');
    const fresh = freshnessState('2026-11-27T13:59:00.000Z', now);
    expect(fresh.stale).toBe(false);

    const stale = freshnessState('2026-11-27T13:57:59.000Z', now);
    expect(stale.stale).toBe(true);
  });
});
