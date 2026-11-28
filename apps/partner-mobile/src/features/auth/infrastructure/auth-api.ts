import { getApiBaseUrl } from '../../../shared/api/config';
import type {
  ApiErrorBody,
  RefreshTokenResponse,
  VerifyOtpResponse,
} from '../domain/types';

export class AuthApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, body: ApiErrorBody | undefined, fallback: string) {
    super(body?.message ?? fallback);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = body?.code;
  }
}

async function parseJson(response: Response): Promise<ApiErrorBody | undefined> {
  try {
    const body = (await response.json()) as ApiErrorBody & {
      message?: string | ApiErrorBody;
    };
    // NestJS may nest `{ code, message }` under `message`.
    if (body && typeof body.message === 'object' && body.message !== null) {
      return body.message;
    }
    if (typeof body.message === 'string') {
      return { code: body.code, message: body.message, correlationId: body.correlationId };
    }
    return body;
  } catch {
    return undefined;
  }
}

export async function requestOtp(phone: string): Promise<{ success: boolean; message: string }> {
  const response = await fetch(`${getApiBaseUrl()}/auth/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ phone }),
  });

  if (!response.ok) {
    throw new AuthApiError(response.status, await parseJson(response), 'Failed to send OTP');
  }

  return (await response.json()) as { success: boolean; message: string };
}

export async function verifyOtp(input: {
  phone: string;
  otp: string;
  deviceFingerprint: string;
  platform: 'android' | 'ios' | 'web';
}): Promise<VerifyOtpResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new AuthApiError(response.status, await parseJson(response), 'OTP verification failed');
  }

  return (await response.json()) as VerifyOtpResponse;
}

export async function refreshTokens(refreshToken: string): Promise<RefreshTokenResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/token/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) {
    throw new AuthApiError(response.status, await parseJson(response), 'Token refresh failed');
  }

  return (await response.json()) as RefreshTokenResponse;
}
