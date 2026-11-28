import type { OfflineQueueStore, QueuedMutation } from '../domain/types';

export function createMemoryOfflineQueueStore(
  seed: QueuedMutation[] = [],
): OfflineQueueStore & { snapshot: () => QueuedMutation[] } {
  let items = [...seed];
  return {
    readAll: () => [...items],
    writeAll: (next) => {
      items = [...next];
    },
    snapshot: () => [...items],
  };
}
