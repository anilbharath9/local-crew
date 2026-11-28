import { z } from 'zod';

// ─── Verification States ─────────────────────────────────────
export const VerificationStateSchema = z.enum([
  'not_started',
  'draft',
  'submitted',
  'automated_precheck',
  'pending_human_review',
  'needs_correction',
  'approved',
  'rejected',
  'suspended',
  'expired',
  'revoked',
]);
export type VerificationState = z.infer<typeof VerificationStateSchema>;

export const VerificationTransitionSchema = z.object({
  from: VerificationStateSchema,
  to: VerificationStateSchema,
  reason: z.string().optional(),
  source: z.enum(['partner', 'admin', 'system']),
  idempotencyKey: z.string().uuid(),
});
export type VerificationTransition = z.infer<typeof VerificationTransitionSchema>;
