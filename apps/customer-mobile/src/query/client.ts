import { QueryClient } from '@tanstack/react-query';

const MAX_RETRIES = 3;

function retryDelay(attemptIndex: number): number {
  // Exponential backoff: 1s, 2s, 4s (Req 55.3)
  return Math.min(1000 * 2 ** attemptIndex, 8000);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: MAX_RETRIES,
        retryDelay,
        staleTime: 30_000,
      },
      mutations: {
        retry: MAX_RETRIES,
        retryDelay,
      },
    },
  });
}
