export const USER_ROLES = ['customer', 'partner', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ADMIN_SUB_ROLES = [
  'super_admin',
  'kyc_reviewer',
  'support',
  'ops_manager',
  'dispute_reviewer',
  'finance_analyst',
  'read_only',
] as const;
export type AdminSubRole = (typeof ADMIN_SUB_ROLES)[number];
