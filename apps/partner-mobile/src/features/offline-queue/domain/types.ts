import type { LeadResponseType } from '../../leads/domain/types';
import type { BookingState } from '../../jobs/domain/types';

export type LeadRespondPayload = {
  responseType: LeadResponseType;
  reason?: string;
  amountPaise?: number;
  currency?: string;
  quoteBasis?: string;
  suggestedSlotStart?: string;
  suggestedSlotEnd?: string;
};

export type QueuedLeadRespond = {
  id: string;
  type: 'lead_respond';
  createdAt: string;
  idempotencyKey: string;
  leadId: string;
  body: LeadRespondPayload;
};

export type QueuedBookingTransition = {
  id: string;
  type: 'booking_transition';
  createdAt: string;
  idempotencyKey: string;
  bookingId: string;
  toState: BookingState;
  reason?: string;
};

export type QueuedMutation = QueuedLeadRespond | QueuedBookingTransition;

export type OfflineQueueStore = {
  readAll(): QueuedMutation[];
  writeAll(items: QueuedMutation[]): void;
};

export function leadRespondIdempotencyKey(
  leadId: string,
  responseType: LeadRespondPayload['responseType'],
): string {
  return `partner-lead-respond:${leadId}:${responseType}`;
}

export function bookingTransitionIdempotencyKey(
  bookingId: string,
  toState: BookingState,
): string {
  return `partner-booking-transition:${bookingId}:${toState}`;
}
