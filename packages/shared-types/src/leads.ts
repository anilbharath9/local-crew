import { z } from 'zod';

// ─── Lead States ──────────────────────────────────────────────
export const LeadStateSchema = z.enum([
  'DRAFT',
  'SUBMITTED',
  'ROUTED',
  'VIEWED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED',
  'QUOTED',
  'CUSTOMER_CONFIRMED',
  'CONVERTED_TO_BOOKING',
]);
export type LeadState = z.infer<typeof LeadStateSchema>;

export const LeadTransitionSchema = z.object({
  from: LeadStateSchema,
  to: LeadStateSchema,
  reason: z.string().optional(),
  source: z.enum(['customer', 'partner', 'admin', 'system']),
  idempotencyKey: z.string().uuid(),
});
export type LeadTransition = z.infer<typeof LeadTransitionSchema>;
