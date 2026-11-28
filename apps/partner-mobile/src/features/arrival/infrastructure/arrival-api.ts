import { apiFetch } from '../../../shared/api/client';
import type { ArrivalVerifyResult, VerifyArrivalRequest } from '../domain/types';

export class ArrivalApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = 'ArrivalApiError';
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
        message: body.message.message ?? `Arrival verify failed (${response.status})`,
        code: body.message.code ?? body.code ?? null,
      };
    }
  } catch {
    // ignore
  }
  return { message: `Arrival verify failed (${response.status})`, code: null };
}

export function friendlyArrivalError(error: ArrivalApiError): string {
  switch (error.code) {
    case 'ARRIVAL_TOKEN_EXPIRED':
      return 'This arrival code has expired. Ask the customer to refresh the QR / code.';
    case 'ARRIVAL_TOKEN_ALREADY_USED':
      return 'Arrival was already verified for this booking.';
    case 'ARRIVAL_TOKEN_INVALID':
      return 'QR token is invalid for this booking.';
    case 'ARRIVAL_CODE_INVALID':
      return 'That 3-digit code does not match. Check with the customer and try again.';
    case 'INVALID_TRANSITION':
      return 'This booking cannot move to Arrived from its current status.';
    case 'ARRIVAL_IDENTITY_CONFIRMATION_REQUIRED':
      return 'Confirm customer identity before using manual override.';
    case 'ARRIVAL_OVERRIDE_REASON_REQUIRED':
      return 'Add a short reason for the manual override.';
    default:
      return error.message;
  }
}

export async function verifyArrival(
  bookingId: string,
  body: VerifyArrivalRequest,
): Promise<ArrivalVerifyResult> {
  const response = await apiFetch(`/bookings/${bookingId}/arrival-verify`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const err = await readError(response);
    throw new ArrivalApiError(response.status, err.message, err.code);
  }
  return (await response.json()) as ArrivalVerifyResult;
}
