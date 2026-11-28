/**
 * Density-based slot helpers (Req 11.4, 11.6 / design computeTimeSlots).
 * Pure functions — no I/O — so property tests can drive them directly.
 */

export const DEFAULT_PREP_MINUTES = 15;
export const DEFAULT_TRAVEL_BUFFER_MINUTES = 15;
export const DEFAULT_SHIFT_START = '09:00:00';
export const DEFAULT_SHIFT_END = '18:00:00';

export interface TimeWindow {
  start: Date;
  end: Date;
}

export interface TimeSlot {
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  density: number;
}

export interface SlotCalculationOptions {
  prepMinutes?: number;
  travelBufferMinutes?: number;
  /** Wall clock used to drop past slots (Req 11.6). */
  now?: Date;
}

/** Slot duration heuristic from design: high density → shorter slots. */
export function computeSlotDuration(density: number): number {
  if (density > 5) return 30;
  if (density >= 2) return 60;
  return 90;
}

export function parseTimeOnDate(dateYmd: string, time: string): Date {
  const normalized = time.length === 5 ? `${time}:00` : time.slice(0, 8);
  return new Date(`${dateYmd}T${normalized}.000Z`);
}

export function buildShiftWindow(
  dateYmd: string,
  startTime: string = DEFAULT_SHIFT_START,
  endTime: string = DEFAULT_SHIFT_END,
): TimeWindow {
  const start = parseTimeOnDate(dateYmd, startTime);
  const end = parseTimeOnDate(dateYmd, endTime);
  if (!(start.getTime() < end.getTime())) {
    return { start, end: new Date(start.getTime() + 60_000) };
  }
  return { start, end };
}

/** Expand busy intervals by prep + travel buffer on both sides (Req 11.4). */
export function expandBusyWithBuffers(
  busy: TimeWindow[],
  prepMinutes: number = DEFAULT_PREP_MINUTES,
  travelBufferMinutes: number = DEFAULT_TRAVEL_BUFFER_MINUTES,
): TimeWindow[] {
  const padMs = (prepMinutes + travelBufferMinutes) * 60_000;
  return busy.map((b) => ({
    start: new Date(b.start.getTime() - padMs),
    end: new Date(b.end.getTime() + padMs),
  }));
}

/** Subtract busy intervals from a shift window; returns free sub-windows. */
export function subtractBusyFromShift(shift: TimeWindow, busy: TimeWindow[]): TimeWindow[] {
  const sorted = [...busy]
    .filter((b) => b.start.getTime() < b.end.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const free: TimeWindow[] = [];
  let cursor = shift.start.getTime();
  const shiftEnd = shift.end.getTime();

  for (const block of sorted) {
    const blockStart = Math.max(block.start.getTime(), shift.start.getTime());
    const blockEnd = Math.min(block.end.getTime(), shiftEnd);
    if (blockEnd <= blockStart) continue;
    if (blockStart > cursor) {
      free.push({ start: new Date(cursor), end: new Date(blockStart) });
    }
    cursor = Math.max(cursor, blockEnd);
  }

  if (cursor < shiftEnd) {
    free.push({ start: new Date(cursor), end: new Date(shiftEnd) });
  }

  return free.filter((w) => w.start.getTime() < w.end.getTime());
}

export function mergeOverlappingWindows(windows: TimeWindow[]): TimeWindow[] {
  if (windows.length === 0) return [];
  const sorted = [...windows].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: TimeWindow[] = [{ ...sorted[0]! }];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i]!;
    const last = merged[merged.length - 1]!;
    if (current.start.getTime() <= last.end.getTime()) {
      if (current.end.getTime() > last.end.getTime()) {
        last.end = current.end;
      }
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

/** Count providers whose free windows overlap the candidate window. */
export function countProvidersInWindow(
  providerFreeWindows: TimeWindow[][],
  window: TimeWindow,
): number {
  let count = 0;
  for (const windows of providerFreeWindows) {
    if (
      windows.some(
        (w) =>
          w.start.getTime() < window.end.getTime() && w.end.getTime() > window.start.getTime(),
      )
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * Slice [start, end) into slots of `durationMinutes`.
 * Drops any slot whose start is before `now` (Req 11.6).
 */
export function generateSlots(
  start: Date,
  end: Date,
  durationMinutes: number,
  density: number,
  now: Date = new Date(),
): TimeSlot[] {
  const durationMs = durationMinutes * 60_000;
  const slots: TimeSlot[] = [];
  let cursor = start.getTime();
  const endMs = end.getTime();
  const nowMs = now.getTime();

  while (cursor + durationMs <= endMs) {
    if (cursor >= nowMs) {
      slots.push({
        startTime: new Date(cursor),
        endTime: new Date(cursor + durationMs),
        durationMinutes,
        density,
      });
    }
    cursor += durationMs;
  }
  return slots;
}

/**
 * Full density pipeline over per-provider free windows.
 * Asserts every returned slot has startTime >= now.
 */
export function computeDensityBasedSlots(
  providerFreeWindows: TimeWindow[][],
  now: Date = new Date(),
): TimeSlot[] {
  const flattened = providerFreeWindows.flat();
  const merged = mergeOverlappingWindows(flattened);
  const slots: TimeSlot[] = [];

  for (const window of merged) {
    const density = countProvidersInWindow(providerFreeWindows, window);
    if (density < 1) continue;
    const durationMinutes = computeSlotDuration(density);
    slots.push(...generateSlots(window.start, window.end, durationMinutes, density, now));
  }

  return slots.filter((slot) => slot.startTime.getTime() >= now.getTime());
}

/**
 * Build free windows for one provider from shift + busy reservations (Req 11.4).
 */
export function computeProviderFreeWindows(
  dateYmd: string,
  shiftStart: string | null | undefined,
  shiftEnd: string | null | undefined,
  busy: TimeWindow[],
  options: SlotCalculationOptions = {},
): TimeWindow[] {
  const prep = options.prepMinutes ?? DEFAULT_PREP_MINUTES;
  const travel = options.travelBufferMinutes ?? DEFAULT_TRAVEL_BUFFER_MINUTES;
  const shift = buildShiftWindow(
    dateYmd,
    shiftStart || DEFAULT_SHIFT_START,
    shiftEnd || DEFAULT_SHIFT_END,
  );
  const expandedBusy = expandBusyWithBuffers(busy, prep, travel);
  return subtractBusyFromShift(shift, expandedBusy);
}

/**
 * Multi-worker agent capacity (Req 11.3): a partner remains free wherever
 * ANY staff member is free. One reserved worker must not hide sibling workers.
 * No active staff → no capacity → empty free windows.
 */
export function computeMultiStaffProviderFreeWindows(
  dateYmd: string,
  shiftStart: string | null | undefined,
  shiftEnd: string | null | undefined,
  staffBusyWindows: TimeWindow[][],
  options: SlotCalculationOptions = {},
): TimeWindow[] {
  if (staffBusyWindows.length === 0) {
    return [];
  }

  const freePerStaff = staffBusyWindows.map((busy) =>
    computeProviderFreeWindows(dateYmd, shiftStart, shiftEnd, busy, options),
  );
  return mergeOverlappingWindows(freePerStaff.flat());
}
