import { useEffect, useState } from 'react';

import {
  closedSessionsDurationSeconds,
  openWorkSession,
  type PartnerBooking,
} from '../domain/types';

/**
 * Counts up total work time = sum of closed session durations + live open session elapsed.
 * Pause = stop session on server; Resume = start a new session (persisted).
 */
export function useWorkSessionTimer(booking: PartnerBooking | undefined): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasOpen = Boolean(booking && openWorkSession(booking));

  useEffect(() => {
    if (!hasOpen) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasOpen]);

  if (!booking) return 0;

  const closed = closedSessionsDurationSeconds(booking);
  const open = openWorkSession(booking);
  if (!open) return closed;

  const startedMs = new Date(open.startedAt).getTime();
  const openElapsed = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  return closed + openElapsed;
}
