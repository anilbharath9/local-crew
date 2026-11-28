import { NotificationEventType } from './notification.types';

/** Keys that must never appear in locked-screen / push preview data (Req 44.5). */
export const SENSITIVE_NOTIFICATION_DATA_KEYS = [
  'address',
  'home_address',
  'homeAddress',
  'residential_address',
  'health',
  'health_details',
  'healthDetails',
  'medical',
  'medical_notes',
  'symptoms',
  'aadhaar',
  'pan',
  'gstin',
  'government_id',
  'governmentId',
  'document_url',
  'documentUrl',
  'phone',
  'phone_e164',
  'phoneE164',
  'latitude',
  'longitude',
  'lat',
  'lng',
  'gps',
  'location',
] as const;

const SENSITIVE_KEY_SET = new Set(
  SENSITIVE_NOTIFICATION_DATA_KEYS.map((k) => k.toLowerCase()),
);

const GENERIC_LOCKED_SCREEN: Record<
  NotificationEventType,
  { title: string; body: string }
> = {
  'lead.routed': {
    title: 'New lead',
    body: 'Open the app to respond.',
  },
  'lead.status_changed': {
    title: 'Lead update',
    body: 'Open the app for details.',
  },
  'booking.status_changed': {
    title: 'Booking update',
    body: 'Open the app for details.',
  },
  'verification.status_changed': {
    title: 'Verification update',
    body: 'Open the app for details.',
  },
  'chat.message_received': {
    title: 'New message',
    body: 'Open the app to read it.',
  },
  'contact.confirmation_nudge': {
    title: 'Confirm your contact',
    body: 'Open the app to confirm or decline.',
  },
  'booking.stuck_status_reminder': {
    title: 'Update booking status',
    body: 'Open the app to update status.',
  },
};

export function isSensitiveNotificationDataKey(key: string): boolean {
  return SENSITIVE_KEY_SET.has(key.toLowerCase());
}

/** Remove health / home / government-ID style fields from push data payloads. */
export function stripSensitiveNotificationData(
  data?: Record<string, string>,
): Record<string, string> | undefined {
  if (!data) {
    return undefined;
  }
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (isSensitiveNotificationDataKey(key)) {
      continue;
    }
    cleaned[key] = value;
  }
  return cleaned;
}

/**
 * Locked-screen safe preview: generic title/body by event type + stripped data.
 * Specific state strings stay in `data` (not shown as the lock-screen body).
 */
export function sanitizePushPreview(input: {
  eventType: NotificationEventType;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Optional override when ARRIVED / EN_ROUTE need a slightly clearer but still non-PII title. */
  previewVariant?: 'arrived' | 'dispatched' | 'default';
}): { title: string; body: string; data?: Record<string, string> } {
  const base = GENERIC_LOCKED_SCREEN[input.eventType];
  let title = base.title;
  let body = base.body;

  if (input.eventType === 'booking.status_changed') {
    if (input.previewVariant === 'arrived') {
      title = 'Partner arrived';
      body = 'Open the app for details.';
    } else if (input.previewVariant === 'dispatched') {
      title = 'Partner on the way';
      body = 'Open the app for details.';
    }
  }

  return {
    title,
    body,
    data: stripSensitiveNotificationData(input.data),
  };
}
