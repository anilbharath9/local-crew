import { z } from 'zod';

// ─── API Error Response ───────────────────────────────────────
// Matches the error semantics from the design document (Req 52.3)

export const ApiErrorSchema = z.object({
  code: z.string(), // e.g. 'RESERVATION_CONFLICT'
  message: z.string(), // localized, user-friendly
  details: z.record(z.string(), z.unknown()).optional(),
  correlationId: z.string(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export interface ApiErrorResponse {
  statusCode: number;
  error: ApiError;
}

// ─── Well-known error codes ───────────────────────────────────
export const ErrorCodes = {
  RESERVATION_CONFLICT: 'RESERVATION_CONFLICT',
  UNVERIFIED_SERVICE: 'UNVERIFIED_SERVICE',
  INVALID_EVIDENCE: 'INVALID_EVIDENCE',
  INVALID_ANSWER: 'INVALID_ANSWER',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  DUPLICATE_REQUEST: 'DUPLICATE_REQUEST',
  INSUFFICIENT_PERMISSION: 'INSUFFICIENT_PERMISSION',
  TWO_PERSON_APPROVAL_REQUIRED: 'TWO_PERSON_APPROVAL_REQUIRED',
} as const;
export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
