import { getPersistedString, setPersistedString } from '../../../shared/storage/mmkv';
import type { OfflineQueueStore, QueuedMutation } from '../domain/types';

export const OFFLINE_QUEUE_STORAGE_KEY = 'offline.mutation.queue.v1';

export function createMmkvOfflineQueueStore(
  read: (key: string) => string | undefined = getPersistedString,
  write: (key: string, value: string) => void = setPersistedString,
): OfflineQueueStore {
  return {
    readAll(): QueuedMutation[] {
      const raw = read(OFFLINE_QUEUE_STORAGE_KEY);
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw) as unknown;
        return Array.isArray(parsed) ? (parsed as QueuedMutation[]) : [];
      } catch {
        return [];
      }
    },
    writeAll(items: QueuedMutation[]): void {
      write(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(items));
    },
  };
}
