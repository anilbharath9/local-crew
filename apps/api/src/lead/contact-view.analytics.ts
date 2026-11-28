/**
 * Contact disclosure analytics classification (Req 6.2 / Task 92).
 * CONTACT_VIEW must never be treated as conversation proof, lead acceptance,
 * callback completion, or a finished booking conversion.
 */

export type ContactFunnelEvent =
  | 'contact_view'
  | 'callback_requested'
  | 'callback_reached'
  | 'lead_accepted'
  | 'lead_converted_to_booking'
  | 'booking_closed';

export const CONVERSION_FUNNEL_EVENTS: ReadonlySet<ContactFunnelEvent> = new Set([
  'lead_converted_to_booking',
  'booking_closed',
]);

export function isConversionFunnelEvent(event: ContactFunnelEvent): boolean {
  return CONVERSION_FUNNEL_EVENTS.has(event);
}

/** Explicit guard used by metrics codepaths and unit tests. */
export function contactViewCountsAsConversion(): false {
  return false;
}

export function classifyContactDisclosureEvent(): 'contact_view' {
  return 'contact_view';
}
