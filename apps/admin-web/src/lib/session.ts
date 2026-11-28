export const ADMIN_ACCESS_TOKEN_KEY = 'localcrew_admin_access_token';
export const ADMIN_REFRESH_TOKEN_KEY = 'localcrew_admin_refresh_token';
export const ADMIN_MFA_VERIFIED_KEY = 'localcrew_admin_mfa_verified';
export const ADMIN_ROLE_KEY = 'localcrew_admin_role';

export type AdminSessionSnapshot = {
  accessToken: string | null;
  refreshToken: string | null;
  mfaVerified: boolean;
  role: string | null;
};

export function readAdminSession(): AdminSessionSnapshot {
  if (typeof window === 'undefined') {
    return {
      accessToken: null,
      refreshToken: null,
      mfaVerified: false,
      role: null,
    };
  }

  return {
    accessToken: window.localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY),
    refreshToken: window.localStorage.getItem(ADMIN_REFRESH_TOKEN_KEY),
    mfaVerified: window.localStorage.getItem(ADMIN_MFA_VERIFIED_KEY) === 'true',
    role: window.localStorage.getItem(ADMIN_ROLE_KEY),
  };
}

export function writeAdminSession(input: {
  accessToken: string;
  refreshToken: string;
  role: string;
  mfaVerified?: boolean;
}): void {
  window.localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY, input.accessToken);
  window.localStorage.setItem(ADMIN_REFRESH_TOKEN_KEY, input.refreshToken);
  window.localStorage.setItem(ADMIN_ROLE_KEY, input.role);
  window.localStorage.setItem(
    ADMIN_MFA_VERIFIED_KEY,
    input.mfaVerified === true ? 'true' : 'false',
  );
}

export function setAdminMfaVerified(verified: boolean): void {
  window.localStorage.setItem(ADMIN_MFA_VERIFIED_KEY, verified ? 'true' : 'false');
}

export function clearAdminSession(): void {
  window.localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(ADMIN_REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(ADMIN_MFA_VERIFIED_KEY);
  window.localStorage.removeItem(ADMIN_ROLE_KEY);
}

export function isAdminRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return role === 'admin' || role.startsWith('admin_') || role.includes('admin');
}
