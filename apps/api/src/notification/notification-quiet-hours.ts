export const DEFAULT_QUIET_HOURS_START_HOUR = 22; // 10 PM
export const DEFAULT_QUIET_HOURS_END_HOUR = 8; // 8 AM
export const DEFAULT_QUIET_HOURS_TIMEZONE = 'Asia/Kolkata';

export type NotificationUrgency = 'urgent' | 'normal';

export interface QuietHoursConfig {
  startHour: number;
  endHour: number;
  /** Fallback timezone when the recipient has none (Req 29.1 defaults). */
  defaultTimezone: string;
}

export function parseQuietHoursConfig(env: {
  start?: string;
  end?: string;
  timezone?: string;
}): QuietHoursConfig {
  const startHour = clampHour(
    parseInt(env.start ?? String(DEFAULT_QUIET_HOURS_START_HOUR), 10),
    DEFAULT_QUIET_HOURS_START_HOUR,
  );
  const endHour = clampHour(
    parseInt(env.end ?? String(DEFAULT_QUIET_HOURS_END_HOUR), 10),
    DEFAULT_QUIET_HOURS_END_HOUR,
  );
  return {
    startHour,
    endHour,
    defaultTimezone: env.timezone?.trim() || DEFAULT_QUIET_HOURS_TIMEZONE,
  };
}

function clampHour(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 23) {
    return fallback;
  }
  return value;
}

/** Local hour (0–23) for an IANA timezone; falls back to default on invalid zones. */
export function localHourInTimezone(
  timeZone: string,
  now: Date,
  fallbackTimezone = DEFAULT_QUIET_HOURS_TIMEZONE,
): number {
  const zone = timeZone.trim() || fallbackTimezone;
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hour: 'numeric',
      hour12: false,
    }).format(now);
    const hour = parseInt(formatted, 10);
    // Some engines emit "24" for midnight — normalize.
    if (hour === 24) {
      return 0;
    }
    return Number.isFinite(hour) ? hour : localHourInTimezone(fallbackTimezone, now, 'UTC');
  } catch {
    if (zone === fallbackTimezone) {
      return now.getUTCHours();
    }
    return localHourInTimezone(fallbackTimezone, now, 'UTC');
  }
}

/**
 * Quiet window is [startHour, 24) U [0, endHour) when start > end (overnight),
 * or [startHour, endHour) when start < end (same-day window).
 */
export function isWithinQuietHours(
  localHour: number,
  config: QuietHoursConfig,
): boolean {
  const { startHour, endHour } = config;
  if (startHour === endHour) {
    return false;
  }
  if (startHour > endHour) {
    return localHour >= startHour || localHour < endHour;
  }
  return localHour >= startHour && localHour < endHour;
}

/**
 * Urgent notifications (new lead, booking arrived, partner dispatched) always send.
 * Non-urgent marketing / operational nudges are suppressed in quiet hours (Req 44.4).
 */
export function shouldSendNotification(input: {
  urgency: NotificationUrgency;
  recipientTimezone?: string | null;
  now?: Date;
  config: QuietHoursConfig;
}): boolean {
  if (input.urgency === 'urgent') {
    return true;
  }

  const now = input.now ?? new Date();
  const tz = input.recipientTimezone?.trim() || input.config.defaultTimezone;
  const hour = localHourInTimezone(tz, now, input.config.defaultTimezone);
  return !isWithinQuietHours(hour, input.config);
}
