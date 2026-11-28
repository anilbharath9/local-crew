import { describe, it, expect, vi } from 'vitest';

import {
  bookingTransitionIdempotencyKey,
  leadRespondIdempotencyKey,
  type QueuedMutation,
} from '../domain/types';
import { createMemoryOfflineQueueStore } from '../infrastructure/memory-queue-store';
import { OfflineMutationQueue } from './offline-queue';
import { replayOfflineQueue } from './replay';

describe('Offline mutation queue (Task 69)', () => {
  it('enqueues FIFO and dedupes by idempotency key (no duplicate rows)', () => {
    const store = createMemoryOfflineQueueStore();
    const queue = new OfflineMutationQueue(store);

    const leadKey = leadRespondIdempotencyKey('lead-1', 'accept');
    const bookingKey = bookingTransitionIdempotencyKey('booking-1', 'EN_ROUTE');

    const first: QueuedMutation = {
      id: '1',
      type: 'lead_respond',
      createdAt: '2026-01-01T00:00:00.000Z',
      idempotencyKey: leadKey,
      leadId: 'lead-1',
      body: { responseType: 'accept' },
    };
    const second: QueuedMutation = {
      id: '2',
      type: 'booking_transition',
      createdAt: '2026-01-01T00:00:01.000Z',
      idempotencyKey: bookingKey,
      bookingId: 'booking-1',
      toState: 'EN_ROUTE',
      reason: 'partner_en_route',
    };
    const duplicateLead: QueuedMutation = {
      ...first,
      id: '3',
      createdAt: '2026-01-01T00:00:02.000Z',
    };

    expect(queue.enqueue(first).inserted).toBe(true);
    expect(queue.enqueue(second).inserted).toBe(true);
    expect(queue.enqueue(duplicateLead).inserted).toBe(false);
    expect(queue.size()).toBe(2);
    expect(queue.list().map((q) => q.idempotencyKey)).toEqual([leadKey, bookingKey]);
  });

  it('replays in FIFO order and preserves idempotency keys', async () => {
    const store = createMemoryOfflineQueueStore();
    const queue = new OfflineMutationQueue(store);

    const leadKey = leadRespondIdempotencyKey('lead-9', 'accept');
    const bookingKey = bookingTransitionIdempotencyKey('booking-9', 'SERVICE_MARKED_COMPLETE');

    queue.enqueue({
      id: 'a',
      type: 'lead_respond',
      createdAt: '2026-01-01T00:00:00.000Z',
      idempotencyKey: leadKey,
      leadId: 'lead-9',
      body: { responseType: 'accept' },
    });
    queue.enqueue({
      id: 'b',
      type: 'booking_transition',
      createdAt: '2026-01-01T00:00:01.000Z',
      idempotencyKey: bookingKey,
      bookingId: 'booking-9',
      toState: 'SERVICE_MARKED_COMPLETE',
    });

    const seen: string[] = [];
    const execute = vi.fn(async (item: QueuedMutation) => {
      seen.push(item.idempotencyKey);
    });

    const result = await replayOfflineQueue(queue, execute);

    expect(result.succeeded).toBe(2);
    expect(result.remaining).toBe(0);
    expect(result.replayedKeys).toEqual([leadKey, bookingKey]);
    expect(seen).toEqual([leadKey, bookingKey]);
    expect(execute).toHaveBeenCalledTimes(2);
    // Same keys the queue stored — server can dedupe; client did not invent new ones
    expect(execute.mock.calls[0]![0].idempotencyKey).toBe(leadKey);
    expect(execute.mock.calls[1]![0].idempotencyKey).toBe(bookingKey);
  });

  it('stops FIFO replay on failure so the head is retried later with the same key', async () => {
    const store = createMemoryOfflineQueueStore();
    const queue = new OfflineMutationQueue(store);
    const key1 = leadRespondIdempotencyKey('lead-x', 'accept');
    const key2 = bookingTransitionIdempotencyKey('booking-x', 'EN_ROUTE');

    queue.enqueue({
      id: '1',
      type: 'lead_respond',
      createdAt: '2026-01-01T00:00:00.000Z',
      idempotencyKey: key1,
      leadId: 'lead-x',
      body: { responseType: 'accept' },
    });
    queue.enqueue({
      id: '2',
      type: 'booking_transition',
      createdAt: '2026-01-01T00:00:01.000Z',
      idempotencyKey: key2,
      bookingId: 'booking-x',
      toState: 'EN_ROUTE',
    });

    const result = await replayOfflineQueue(queue, async (item) => {
      if (item.idempotencyKey === key1) {
        throw new Error('network');
      }
    });

    expect(result.succeeded).toBe(0);
    expect(result.failedKey).toBe(key1);
    expect(result.remaining).toBe(2);
    expect(queue.peek()?.idempotencyKey).toBe(key1);
  });
});
