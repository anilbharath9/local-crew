import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ADMIN_MFA_VERIFIED_KEY,
  clearAdminSession,
  isAdminRole,
  readAdminSession,
  setAdminMfaVerified,
  writeAdminSession,
} from './session';

describe('admin session helpers', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('isAdminRole recognizes admin roles', () => {
    expect(isAdminRole('admin')).toBe(true);
    expect(isAdminRole('admin_ops')).toBe(true);
    expect(isAdminRole('customer')).toBe(false);
    expect(isAdminRole(null)).toBe(false);
  });

  it('persists MFA verified flag for AdminMfaGuard', () => {
    writeAdminSession({
      accessToken: 'a',
      refreshToken: 'r',
      role: 'admin',
      mfaVerified: false,
    });
    expect(readAdminSession().mfaVerified).toBe(false);

    setAdminMfaVerified(true);
    expect(store.get(ADMIN_MFA_VERIFIED_KEY)).toBe('true');
    expect(readAdminSession().mfaVerified).toBe(true);

    clearAdminSession();
    expect(readAdminSession().accessToken).toBeNull();
  });
});
