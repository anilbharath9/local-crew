import { z } from 'zod';

// ─── Generic Transition Map type ─────────────────────────────
// Used by shared-constants to define legal transitions per state

export type TransitionMap<S extends string> = Record<S, readonly S[]>;

// ─── Pagination ───────────────────────────────────────────────
// Cursor-based pagination (Req 52.2)

export const PaginatedRequestSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
});
export type PaginatedRequest = z.infer<typeof PaginatedRequestSchema>;

export interface PaginatedResponse<T> {
  data: T[];
  cursor: string | null; // null = no more pages
  hasMore: boolean;
}

// ─── Activity Event ───────────────────────────────────────────
// Immutable audit-trail rows for all state transitions

export const ActivityEventSchema = z.object({
  id: z.string().uuid(),
  entityType: z.enum(['lead', 'booking', 'verification', 'partner']),
  entityId: z.string().uuid(),
  fromState: z.string().nullable(),
  toState: z.string(),
  actorId: z.string().uuid().nullable(), // null for system actor
  actorType: z.enum(['customer', 'partner', 'admin', 'system']),
  metadata: z.record(z.string(), z.unknown()).optional(),
  createdAt: z.string().datetime(),
});
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;
