import type { AuthUser } from '../domain/types';

/** Decode JWT payload without verification (client bootstrap / display only). */
export function decodeAccessTokenUser(accessToken: string): AuthUser | null {
  try {
    const payloadPart = accessToken.split('.')[1];
    if (!payloadPart) {
      return null;
    }
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as {
      sub?: string;
      phone?: string;
      role?: string;
    };
    if (!payload.sub) {
      return null;
    }
    return {
      id: payload.sub,
      phoneE164: payload.phone ?? '',
      role: payload.role ?? 'customer',
    };
  } catch {
    return null;
  }
}
