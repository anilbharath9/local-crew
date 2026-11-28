import type { ApiClientConfig, ApiErrorBody } from './types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly body: ApiErrorBody;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message ?? `Request failed (${status})`);
    this.name = 'ApiClientError';
    this.status = status;
    this.body = body;
  }
}

export async function apiFetch<T>(
  config: ApiClientConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const base = config.baseUrl.replace(/\/$/, '');
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;

  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const token = config.getAccessToken ? await config.getAccessToken() : null;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, { ...init, headers });

  if (response.status === 401) {
    config.onUnauthorized?.();
  }

  if (!response.ok) {
    let body: ApiErrorBody = { message: `Request failed (${response.status})` };
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiClientError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
