import type { NotificationUrgency } from './notification-quiet-hours';

export type NotificationEventType =
  | 'lead.routed'
  | 'lead.status_changed'
  | 'booking.status_changed'
  | 'verification.status_changed'
  | 'chat.message_received'
  | 'contact.confirmation_nudge'
  | 'booking.stuck_status_reminder';

/** Time-critical kinds that SMS-fallback after push failure (Task 90 / Req 44.2). */
export type SmsFallbackKind = 'new_lead' | 'partner_arrived';

export interface NotificationRecipient {
  userId: string;
  /** Optional partner id when the recipient is addressed via partner routing. */
  partnerId?: string;
}

export interface SmsFallbackConfig {
  kind: SmsFallbackKind;
  message: string;
  /** When set, only these users receive SMS fallback (e.g. customer for ARRIVED). */
  recipientUserIds?: string[];
}

export interface NotifyRequest {
  eventType: NotificationEventType;
  entityId: string;
  recipients: NotificationRecipient[];
  title: string;
  body: string;
  data?: Record<string, string>;
  smsFallback?: SmsFallbackConfig;
  /** Urgent events bypass quiet hours (Req 44.4). Default: normal. */
  urgency?: NotificationUrgency;
  previewVariant?: 'arrived' | 'dispatched' | 'default';
  /** Optional clock override for quiet-hours tests. */
  now?: Date;
}
