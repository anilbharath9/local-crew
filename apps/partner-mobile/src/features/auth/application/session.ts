import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../../../shared/storage/secure-store';
import { store } from '../../../store';
import { refreshTokens } from '../infrastructure/auth-api';
import { decodeAccessTokenUser } from '../infrastructure/jwt';
import type { AuthTokens, AuthUser } from '../domain/types';
import { setAuthenticated, setUnauthenticated } from './authSlice';

let refreshInFlight: Promise<string | null> | null = null;

export async function persistSession(user: AuthUser, tokens: AuthTokens): Promise<void> {
  await saveTokens(tokens.accessToken, tokens.refreshToken);
  store.dispatch(setAuthenticated(user));
}

export async function clearSession(): Promise<void> {
  await clearTokens();
  store.dispatch(setUnauthenticated());
}

export async function bootstrapSession(): Promise<void> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    store.dispatch(setUnauthenticated());
    return;
  }

  const user = decodeAccessTokenUser(accessToken) ?? {
    id: 'session',
    phoneE164: '',
    role: 'partner',
  };
  store.dispatch(setAuthenticated(user));
}

/**
 * Silent refresh on 401. Returns a new access token, or null after clearing credentials.
 */
export async function silentRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      await clearSession();
      return null;
    }

    try {
      const result = await refreshTokens(refreshToken);
      await saveTokens(result.tokens.accessToken, result.tokens.refreshToken);
      return result.tokens.accessToken;
    } catch {
      await clearSession();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}
