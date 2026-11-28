import type { QueuedMutation } from '../domain/types';
import type { OfflineMutationQueue } from './offline-queue';

export type MutationExecutor = (item: QueuedMutation) => Promise<void>;

export type ReplayResult = {
  attempted: number;
  succeeded: number;
  /** Idempotency keys sent during this replay, in FIFO order. */
  replayedKeys: string[];
  /** Stopped early because an item failed (network or server). */
  failedKey: string | null;
  remaining: number;
};

/**
 * Replay queued mutations FIFO. On failure, stop so order is preserved for the next attempt.
 * Successful items are removed; failed head stays at the front.
 */
export async function replayOfflineQueue(
  queue: OfflineMutationQueue,
  execute: MutationExecutor,
): Promise<ReplayResult> {
  const replayedKeys: string[] = [];
  let succeeded = 0;
  let attempted = 0;
  let failedKey: string | null = null;

  while (true) {
    const head = queue.peek();
    if (!head) break;

    attempted += 1;
    try {
      await execute(head);
      queue.removeById(head.id);
      replayedKeys.push(head.idempotencyKey);
      succeeded += 1;
    } catch {
      failedKey = head.idempotencyKey;
      break;
    }
  }

  return {
    attempted,
    succeeded,
    replayedKeys,
    failedKey,
    remaining: queue.size(),
  };
}
