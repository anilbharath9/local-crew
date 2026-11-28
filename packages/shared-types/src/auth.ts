import { z } from 'zod';

// ─── Auth DTOs ────────────────────────────────────────────────

export const AuthTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int().positive(), // seconds until access token expires
  tokenType: z.literal('Bearer'),
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const SessionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  deviceId: z.string().uuid(),
  refreshTokenHash: z.string(),
  mfaVerified: z.boolean().default(false),
  revokedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type Session = z.infer<typeof SessionSchema>;

// ─── User Roles ───────────────────────────────────────────────

export const UserRoleSchema = z.enum(['customer', 'partner', 'admin']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const AdminSubRoleSchema = z.enum([
  'super_admin',
  'kyc_reviewer',
  'support',
  'ops_manager',
  'dispute_reviewer',
  'finance_analyst',
  'read_only',
]);
export type AdminSubRole = z.infer<typeof AdminSubRoleSchema>;
