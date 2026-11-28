import type { BookingState } from '../../jobs/domain/types';
import {
  bookingTransitionIdempotencyKey,
  leadRespondIdempotencyKey,
  type LeadRespondPayload,
  type QueuedMutation,
} from '../domain/types';
import { executeQueuedMutation } from '../infrastructure/execute-queued-mutation';
import { isLikelyNetworkError, isNetworkOnline } from '../infrastructure/network';
import { createMmkvOfflineQueueStore } from '../infrastructure/mmkv-queue-store';
import { OfflineMutationQueue } from './offline-queue';
import { replayOfflineQueue } from './replay';

let queueSingleton: OfflineMutationQueue | null = null;
let replayInFlight: Promise<unknown> | null = null;

export function getOfflineMutationQueue(): OfflineMutationQueue {
  if (!queueSingleton) {
    queueSingleton = new OfflineMutationQueue(createMmkvOfflineQueueStore());
  }
  return queueSingleton;
}

/** Test seam — replace the singleton queue. */
export function setOfflineMutationQueueForTests(queue: OfflineMutationQueue | null): void {
  queueSingleton = queue;
}

function newId(): string {
  return `oq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export type OfflineAwareResult<T> =
  | { status: 'executed'; result: T }
  | { status: 'queued'; item: QueuedMutation };

export async function respondToLeadOfflineAware(
  leadId: string,
  body: LeadRespondPayload,
  executeOnline: (leadId: string, body: LeadRespondPayload, idempotencyKey: string) => Promise<unknown>,
): Promise<OfflineAwareResult<unknown>> {
  const idempotencyKey = leadRespondIdempotencyKey(leadId, body.responseType);
  const online = await isNetworkOnline();

  if (!online) {
    const { item } = getOfflineMutationQueue().enqueue({
      id: newId(),
      type: 'lead_respond',
      createdAt: new Date().toISOString(),
      idempotencyKey,
      leadId,
      body,
    });
    return { status: 'queued', item };
  }

  try {
    const result = await executeOnline(leadId, body, idempotencyKey);
    return { status: 'executed', result };
  } catch (error) {
    if (!isLikelyNetworkError(error)) throw error;
    const { item } = getOfflineMutationQueue().enqueue({
      id: newId(),
      type: 'lead_respond',
      createdAt: new Date().toISOString(),
      idempotencyKey,
      leadId,
      body,
    });
    return { status: 'queued', item };
  }
}

export async function transitionBookingOfflineAware(
  bookingId: string,
  toState: BookingState,
  reason: string | undefined,
  executeOnline: (
    bookingId: string,
    toState: BookingState,
    reason: string | undefined,
    idempotencyKey: string,
  ) => Promise<unknown>,
): Promise<OfflineAwareResult<unknown>> {
  const idempotencyKey = bookingTransitionIdempotencyKey(bookingId, toState);
  const online = await isNetworkOnline();

  if (!online) {
    const { item } = getOfflineMutationQueue().enqueue({
      id: newId(),
      type: 'booking_transition',
      createdAt: new Date().toISOString(),
      idempotencyKey,
      bookingId,
      toState,
      reason,
    });
    return { status: 'queued', item };
  }

  try {
    const result = await executeOnline(bookingId, toState, reason, idempotencyKey);
    return { status: 'executed', result };
  } catch (error) {
    if (!isLikelyNetworkError(error)) throw error;
    const { item } = getOfflineMutationQueue().enqueue({
      id: newId(),
      type: 'booking_transition',
      createdAt: new Date().toISOString(),
      idempotencyKey,
      bookingId,
      toState,
      reason,
    });
    return { status: 'queued', item };
  }
}

export async function flushOfflineMutationQueue(): Promise<void> {
  if (replayInFlight) {
    await replayInFlight;
    return;
  }
  replayInFlight = replayOfflineQueue(getOfflineMutationQueue(), executeQueuedMutation).finally(
    () => {
      replayInFlight = null;
    },
  );
  await replayInFlight;
}
