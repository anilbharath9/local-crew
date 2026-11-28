/** Base API URL including `/v1` version prefix. */
export function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
  return raw.replace(/\/$/, '') + '/v1';
}
