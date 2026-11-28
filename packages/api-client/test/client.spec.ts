import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApiClientError, createApiClient } from '../src';

describe('@localcrew/api-client (Task 93)', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('attaches bearer token and parses JSON success bodies', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
    });

    const client = createApiClient({
      baseUrl: 'http://localhost:3000',
      getAccessToken: () => 'token-abc',
    });

    const result = await client.health.get();
    expect(result).toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/v1/health',
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );
    const headers = fetchMock.mock.calls[0]![1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer token-abc');
  });

  it('throws ApiClientError on non-OK responses', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ code: 'UNAUTHORIZED', message: 'Invalid token' }),
    });

    const onUnauthorized = vi.fn();
    const client = createApiClient({
      baseUrl: 'http://localhost:3000',
      onUnauthorized,
    });

    await expect(client.admin.getDashboard()).rejects.toBeInstanceOf(ApiClientError);
    expect(onUnauthorized).toHaveBeenCalled();
  });
});
