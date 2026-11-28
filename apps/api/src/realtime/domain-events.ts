import type { BookingState, LeadState } from '@localcrew/shared-types';

/** Domain event emitted by LeadService.routeLead (Req 16.1, 16.4). */
export const LEAD_ROUTED_EVENT = 'lead.routed';

/** Domain event emitted after a legal lead state transition is committed. */
export const LEAD_STATUS_CHANGED_EVENT = 'lead.status_changed';

/** Domain event emitted after a legal booking state transition is committed. */
export const BOOKING_STATUS_CHANGED_EVENT = 'booking.status_changed';

/** Domain event emitted after an expired held reservation is released (Req 11.2). */
export const RESERVATION_EXPIRED_EVENT = 'reservation.expired';

/** Domain event emitted after a legal verification case transition is committed. */
export const VERIFICATION_STATUS_CHANGED_EVENT = 'verification.status_changed';

/** Socket.io event delivered to each routed partner's `user:{userId}` room. */
export const SOCKET_LEAD_ROUTED = 'lead_routed';

/** Socket.io event delivered to the customer's `user:{userId}` room. */
export const SOCKET_LEAD_STATUS_CHANGED = 'lead_status_changed';

/** Socket.io event delivered to the customer and partner `user:{userId}` rooms. */
export const SOCKET_BOOKING_STATUS_CHANGED = 'booking_status_changed';

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export interface LeadRoutedEventPayload {
  leadId: string;
  categoryId: string;
  partnerIds: string[];
  correlationId: string;
}

export interface LeadStatusChangedEventPayload {
  leadId: string;
  customerId: string;
  fromState: LeadState;
  toState: LeadState;
  correlationId: string;
}

export interface ReservationExpiredEventPayload {
  reservationId: string;
  resourceType: string;
  resourceId: string;
  categoryId: string;
  bookingId: string | null;
  startTime: string;
  endTime: string;
  releasedAt: string;
}

export interface BookingStatusChangedEventPayload {
  bookingId: string;
  customerId: string;
  partnerId: string;
  fromState: BookingState;
  toState: BookingState;
  correlationId: string;
}

export interface VerificationStatusChangedEventPayload {
  caseId: string;
  partnerId: string;
  partnerUserId: string;
  categoryId: string;
  fromState: string;
  toState: string;
  correlationId: string;
}
