import { getAccessToken } from '../storage/secure-store';
import { silentRefreshAccessToken } from '../../features/auth/application/session';
import { getApiBaseUrl } from './config';

export type ApiRequestInit = RequestInit & {
  /** Skip Authorization header (public endpoints). */
  skipAuth?: boolean;
};

/**
 * Authenticated fetch with silent token refresh on 401 (Req 55.3).
 * On refresh failure, credentials are cleared and the caller receives the 401 response.
 */
export async function apiFetch(path: string, init: ApiRequestInit = {}): Promise<Response> {
  const { skipAuth, headers, ...rest } = init;
  const url = path.startsWith('http') ? path : `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  const buildHeaders = async (accessToken: string | null): Promise<Headers> => {
    const next = new Headers(headers);
    if (!next.has('Accept')) {
      next.set('Accept', 'application/json');
    }
    if (rest.body && !next.has('Content-Type')) {
      next.set('Content-Type', 'application/json');
    }
    if (!skipAuth && accessToken) {
      next.set('Authorization', `Bearer ${accessToken}`);
    }
    return next;
  };

  let accessToken = skipAuth ? null : await getAccessToken();
  let response = await fetch(url, {
    ...rest,
    headers: await buildHeaders(accessToken),
  });

  if (response.status !== 401 || skipAuth) {
    return response;
  }

  const refreshed = await silentRefreshAccessToken();
  if (!refreshed) {
    return response;
  }

  accessToken = refreshed;
  response = await fetch(url, {
    ...rest,
    headers: await buildHeaders(accessToken),
  });
  return response;
}
