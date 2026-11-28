import { getApiBaseUrl } from './config';

/** Socket.io connects to the API host (without `/v1`). */
export function getSocketBaseUrl(): string {
  return getApiBaseUrl().replace(/\/v1\/?$/, '');
}
