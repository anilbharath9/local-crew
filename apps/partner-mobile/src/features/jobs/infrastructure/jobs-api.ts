import { apiFetch } from '../../../shared/api/client';
import type {
  BookingState,
  DeclaredPaymentMethod,
  PartnerBooking,
  WorkSession,
} from '../domain/types';

export class JobsApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = 'JobsApiError';
    this.status = status;
    this.code = code;
  }
}

async function readError(response: Response): Promise<{ message: string; code: string | null }> {
  try {
    const body = (await response.json()) as {
      message?: string | { message?: string; code?: string };
      code?: string;
    };
    if (typeof body.message === 'string') {
      return { message: body.message, code: body.code ?? null };
    }
    if (body.message && typeof body.message === 'object') {
      return {
        message: body.message.message ?? `Request failed (${response.status})`,
        code: body.message.code ?? body.code ?? null,
      };
    }
  } catch {
    // ignore
  }
  return { message: `Request failed (${response.status})`, code: null };
}

async function throwIfNotOk(response: Response): Promise<void> {
  if (response.ok) return;
  const err = await readError(response);
  throw new JobsApiError(response.status, err.message, err.code);
}

export async function fetchPartnerJobs(): Promise<PartnerBooking[]> {
  const response = await apiFetch('/partner/bookings');
  await throwIfNotOk(response);
  return (await response.json()) as PartnerBooking[];
}

export async function fetchBooking(bookingId: string): Promise<PartnerBooking> {
  const response = await apiFetch(`/bookings/${bookingId}`);
  await throwIfNotOk(response);
  return (await response.json()) as PartnerBooking;
}

export type TransitionBookingResult =
  | { queued: false; booking: PartnerBooking }
  | { queued: true; message: string };

export async function transitionBooking(
  bookingId: string,
  toState: BookingState,
  reason?: string,
): Promise<TransitionBookingResult> {
  const { transitionBookingOfflineAware } = await import(
    '../../offline-queue/application/offline-mutations'
  );

  const outcome = await transitionBookingOfflineAware(
    bookingId,
    toState,
    reason,
    async (id, state, transitionReason, idempotencyKey) => {
      const response = await apiFetch(`/bookings/${id}/transitions`, {
        method: 'POST',
        body: JSON.stringify({
          toState: state,
          ...(transitionReason ? { reason: transitionReason } : {}),
        }),
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      await throwIfNotOk(response);
      return (await response.json()) as PartnerBooking;
    },
  );

  if (outcome.status === 'queued') {
    return {
      queued: true,
      message: 'Saved offline — will sync when you are back online',
    };
  }
  return { queued: false, booking: outcome.result as PartnerBooking };
}

export async function startWorkSession(bookingId: string): Promise<WorkSession> {
  const response = await apiFetch(`/bookings/${bookingId}/work-sessions`, {
    method: 'POST',
    body: JSON.stringify({ trigger: 'manual' }),
    headers: { 'Idempotency-Key': `ws-start-${bookingId}-${Date.now()}` },
  });
  await throwIfNotOk(response);
  return (await response.json()) as WorkSession;
}

export async function stopWorkSession(
  bookingId: string,
  sessionId: string,
  reason?: string,
): Promise<WorkSession> {
  const response = await apiFetch(`/bookings/${bookingId}/work-sessions/${sessionId}/stop`, {
    method: 'PUT',
    body: JSON.stringify(reason ? { reason } : {}),
  });
  await throwIfNotOk(response);
  return (await response.json()) as WorkSession;
}

export type PresignResult = {
  uploadUrl: string;
  storageKey: string;
  bucket: string;
  publicUrl: string | null;
  headers: { 'Content-Type': string };
};

export async function presignCompletionProof(input: {
  mimeType: string;
  fileSizeBytes: number;
  fileName?: string;
}): Promise<PresignResult> {
  const response = await apiFetch('/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({
      purpose: 'completion_proof',
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      fileName: input.fileName,
    }),
  });
  await throwIfNotOk(response);
  return (await response.json()) as PresignResult;
}

export async function uploadCompletionProof(
  bookingId: string,
  body: { imageUrl: string; storageKey: string },
): Promise<unknown> {
  const response = await apiFetch(`/bookings/${bookingId}/completion-proof`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  await throwIfNotOk(response);
  return response.json();
}

export async function declarePayment(
  bookingId: string,
  body: { paymentMethod: DeclaredPaymentMethod; amountPaise?: number; note?: string },
): Promise<{ paymentStatus: { displayLabel: string; confirmationLabel: string | null } }> {
  const response = await apiFetch(`/bookings/${bookingId}/payments/declare`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  await throwIfNotOk(response);
  return (await response.json()) as {
    paymentStatus: { displayLabel: string; confirmationLabel: string | null };
  };
}
