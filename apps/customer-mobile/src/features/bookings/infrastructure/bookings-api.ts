import { apiFetch } from '../../../shared/api/client';
import type { CustomerBooking, CustomerLead } from '../domain/types';

export class BookingsApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'BookingsApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | { message?: string } };
    if (typeof body.message === 'string') return body.message;
    if (body.message && typeof body.message === 'object' && body.message.message) {
      return body.message.message;
    }
  } catch {
    // ignore
  }
  return `Request failed (${response.status})`;
}

export async function fetchCustomerLeads(): Promise<CustomerLead[]> {
  const response = await apiFetch('/leads');
  if (!response.ok) {
    throw new BookingsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CustomerLead[];
}

export async function fetchCustomerBookings(): Promise<CustomerBooking[]> {
  const response = await apiFetch('/bookings');
  if (!response.ok) {
    throw new BookingsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CustomerBooking[];
}

export async function fetchCustomerBooking(bookingId: string): Promise<CustomerBooking> {
  const response = await apiFetch(`/bookings/${bookingId}`);
  if (!response.ok) {
    throw new BookingsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CustomerBooking;
}

export type CreateBookingInput = {
  partnerId: string;
  categoryId: string;
  leadId?: string;
  agreedRatePaise: number;
  agreedTerms: Record<string, unknown>;
  customerSnapshot: Record<string, unknown>;
  partnerSnapshot: Record<string, unknown>;
  scheduledStart?: string;
  scheduledEnd?: string;
};

export async function createCustomerBooking(
  input: CreateBookingInput,
  idempotencyKey?: string,
): Promise<CustomerBooking> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const response = await apiFetch('/bookings', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new BookingsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CustomerBooking;
}

export async function transitionCustomerBooking(
  bookingId: string,
  toState: string,
  reason?: string,
  idempotencyKey?: string,
): Promise<CustomerBooking> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const response = await apiFetch(`/bookings/${bookingId}/transitions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ toState, reason }),
  });
  if (!response.ok) {
    throw new BookingsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CustomerBooking;
}
