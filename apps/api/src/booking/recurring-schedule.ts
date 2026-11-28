export type RecurringCadence = 'hourly' | 'weekly' | 'monthly';

export interface RecurringSchedulePayload {
  /** ISO start used as the first occurrence (required on create). */
  startAt?: string;
  durationMinutes?: number;
  agreedRatePaise?: number;
  agreedTerms?: Record<string, unknown>;
  customerSnapshot?: Record<string, unknown>;
  partnerSnapshot?: Record<string, unknown>;
  /** Optional staff for availability capacity holds (Req 59.1). */
  staffIds?: string[];
  /** Optional equipment resource IDs held atomically with staff (Req 38.3). */
  equipmentIds?: string[];
  /** True while capacity is held for next_occurrence. */
  capacityHeld?: boolean;
  /** Resource reservation IDs currently holding capacity. */
  reservationIds?: string[];
  /** Audit of capacity deltas. */
  capacityLedger?: Array<{
    at: string;
    action: 'hold' | 'restore';
    units: number;
    reason: string;
  }>;
  [key: string]: unknown;
}

/** Advance an occurrence timestamp by one cadence step. */
export function advanceOccurrence(
  cadence: RecurringCadence,
  from: Date,
): Date {
  const next = new Date(from.getTime());
  if (cadence === 'hourly') {
    next.setUTCHours(next.getUTCHours() + 1);
    return next;
  }
  if (cadence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  // monthly — same UTC day-of-month when possible
  const day = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + 1, 1);
  const dim = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, dim));
  return next;
}

export function occurrenceWindow(
  start: Date,
  durationMinutes: number,
): { startTime: Date; endTime: Date } {
  const endTime = new Date(start.getTime() + Math.max(1, durationMinutes) * 60_000);
  return { startTime: start, endTime };
}

export function appendCapacityLedger(
  schedule: RecurringSchedulePayload,
  action: 'hold' | 'restore',
  reason: string,
  at: Date = new Date(),
): RecurringSchedulePayload {
  const ledger = [...(schedule.capacityLedger ?? [])];
  ledger.push({
    at: at.toISOString(),
    action,
    units: 1,
    reason,
  });
  return {
    ...schedule,
    capacityHeld: action === 'hold',
    capacityLedger: ledger,
  };
}
