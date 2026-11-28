import { z } from 'zod';

// ─── Booking States ───────────────────────────────────────────
export const BookingStateSchema = z.enum([
  'REQUESTED',
  'AWAITING_PARTNER',
  'PARTNER_ACCEPTED',
  'CONFIRMED',
  'ASSIGNED',
  'EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
  'SERVICE_MARKED_COMPLETE',
  'CUSTOMER_CONFIRMED',
  'DISPUTED',
  'REFUND_PENDING',
  'CLOSED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_PARTNER',
  'NO_SHOW',
  'REFUNDED',
  'ADMIN_CLOSED',
]);
export type BookingState = z.infer<typeof BookingStateSchema>;

export const BookingTransitionSchema = z.object({
  from: BookingStateSchema,
  to: BookingStateSchema,
  reason: z.string().optional(),
  source: z.enum(['customer', 'partner', 'admin', 'system']),
  idempotencyKey: z.string().uuid(),
});
export type BookingTransition = z.infer<typeof BookingTransitionSchema>;
