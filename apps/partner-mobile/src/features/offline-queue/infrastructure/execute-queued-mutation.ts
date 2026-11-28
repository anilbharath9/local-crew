import { apiFetch } from '../../../shared/api/client';
import type { QueuedMutation } from '../domain/types';

/**
 * Dispatches a queued mutation to the API, always forwarding the stored idempotency key.
 */
export async function executeQueuedMutation(item: QueuedMutation): Promise<void> {
  if (item.type === 'lead_respond') {
    const response = await apiFetch(`/leads/${item.leadId}/respond`, {
      method: 'POST',
      body: JSON.stringify(item.body),
      headers: { 'Idempotency-Key': item.idempotencyKey },
    });
    if (!response.ok) {
      throw new Error(`Queued lead_respond failed (${response.status})`);
    }
    return;
  }

  if (item.type === 'booking_transition') {
    const response = await apiFetch(`/bookings/${item.bookingId}/transitions`, {
      method: 'POST',
      body: JSON.stringify({
        toState: item.toState,
        ...(item.reason ? { reason: item.reason } : {}),
      }),
      headers: { 'Idempotency-Key': item.idempotencyKey },
    });
    if (!response.ok) {
      throw new Error(`Queued booking_transition failed (${response.status})`);
    }
    return;
  }

  const _exhaustive: never = item;
  throw new Error(`Unknown queued mutation type: ${JSON.stringify(_exhaustive)}`);
}
