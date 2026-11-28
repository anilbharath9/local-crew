import type { OfflineQueueStore, QueuedMutation } from '../domain/types';

/**
 * FIFO offline mutation queue persisted via an injectable store (MMKV in app, memory in tests).
 * Same idempotencyKey is not enqueued twice — prevents duplicate delivery rows on replay.
 */
export class OfflineMutationQueue {
  constructor(private readonly store: OfflineQueueStore) {}

  list(): QueuedMutation[] {
    return this.store.readAll();
  }

  size(): number {
    return this.store.readAll().length;
  }

  /**
   * Append if idempotency key is new. Returns the queued item (existing or new).
   */
  enqueue(item: QueuedMutation): { item: QueuedMutation; inserted: boolean } {
    const current = this.store.readAll();
    const existing = current.find((q) => q.idempotencyKey === item.idempotencyKey);
    if (existing) {
      return { item: existing, inserted: false };
    }
    this.store.writeAll([...current, item]);
    return { item, inserted: true };
  }

  /** Peek head without removing. */
  peek(): QueuedMutation | null {
    return this.store.readAll()[0] ?? null;
  }

  /** Remove and return head (FIFO). */
  dequeue(): QueuedMutation | null {
    const current = this.store.readAll();
    if (current.length === 0) return null;
    const [head, ...rest] = current;
    this.store.writeAll(rest);
    return head;
  }

  /** Remove by id (e.g. after successful replay of that item). */
  removeById(id: string): void {
    this.store.writeAll(this.store.readAll().filter((q) => q.id !== id));
  }

  clear(): void {
    this.store.writeAll([]);
  }
}
