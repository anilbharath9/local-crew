// ─── @localcrew/shared-types ───────────────────────────────────
// Barrel export — single source of truth for all DTOs, enums, Zod schemas

// Lead domain
export {
  LeadStateSchema,
  type LeadState,
  LeadTransitionSchema,
  type LeadTransition,
} from './leads';

// Booking domain
export {
  BookingStateSchema,
  type BookingState,
  BookingTransitionSchema,
  type BookingTransition,
} from './bookings';

// Verification domain
export {
  VerificationStateSchema,
  type VerificationState,
  VerificationTransitionSchema,
  type VerificationTransition,
} from './verification';

// Auth & session
export {
  AuthTokensSchema,
  type AuthTokens,
  SessionSchema,
  type Session,
  UserRoleSchema,
  type UserRole,
  AdminSubRoleSchema,
  type AdminSubRole,
} from './auth';

// Error types
export {
  ApiErrorSchema,
  type ApiError,
  type ApiErrorResponse,
  ErrorCodes,
  type ErrorCode,
} from './errors';

// Common / shared utilities
export {
  type TransitionMap,
  PaginatedRequestSchema,
  type PaginatedRequest,
  type PaginatedResponse,
  ActivityEventSchema,
  type ActivityEvent,
} from './common';
