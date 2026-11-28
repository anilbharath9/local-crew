import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { generateSync } from 'otplib';
import { AuthService } from '../src/auth/services/auth.service';
import { OtpStore } from '../src/auth/services/otp-store.service';
import { AdminMfaGuard } from '../src/auth/guards/admin-mfa.guard';

describe('Task 13: Admin MFA (TOTP Setup, Verify, AdminMfaGuard)', () => {
  let users: Map<string, any>;
  let profiles: Map<string, any>;
  let sessions: Map<string, any>;
  let authService: AuthService;
  let adminMfaGuard: AdminMfaGuard;

  beforeEach(() => {
    users = new Map([
      [
        'admin-1',
        {
          id: 'admin-1',
          phoneE164: '+919999900099',
          email: 'admin@localcrew.com',
          role: 'admin',
          status: 'active',
        },
      ],
      [
        'cust-1',
        {
          id: 'cust-1',
          phoneE164: '+919999900001',
          role: 'customer',
          status: 'active',
        },
      ],
    ]);
    profiles = new Map();
    sessions = new Map([
      [
        'admin-sess-1',
        {
          id: 'admin-sess-1',
          userId: 'admin-1',
          mfaVerified: false,
          revokedAt: null,
          expiresAt: new Date(Date.now() + 86400_000),
        },
      ],
    ]);

    const mockUserRepo: any = {
      findOne: vi.fn(({ where }) => Promise.resolve(users.get(where.id) ?? null)),
    };
    const mockProfileRepo: any = {
      findOne: vi.fn(({ where }) => Promise.resolve(profiles.get(where.userId) ?? null)),
      create: vi.fn((d) => d),
      save: vi.fn((d) => {
        profiles.set(d.userId, d);
        return Promise.resolve(d);
      }),
    };
    const mockDeviceRepo: any = {
      findOne: vi.fn(),
      create: vi.fn((d) => d),
      save: vi.fn((d) => Promise.resolve(d)),
    };
    const mockSessionRepo: any = {
      findOne: vi.fn(({ where }) => Promise.resolve(sessions.get(where.id) ?? null)),
      create: vi.fn((d) => d),
      save: vi.fn((d) => {
        sessions.set(d.id, d);
        return Promise.resolve(d);
      }),
      update: vi.fn(({ id }, patch) => {
        const s = sessions.get(id);
        if (s) sessions.set(id, { ...s, ...patch });
        return Promise.resolve({ affected: s ? 1 : 0 });
      }),
    };
    const mockJwtService: any = { sign: vi.fn().mockReturnValue('jwt') };

    authService = new AuthService(
      mockUserRepo,
      mockProfileRepo,
      mockDeviceRepo,
      mockSessionRepo,
      { sendSms: vi.fn() },
      new OtpStore(),
      mockJwtService,
    );
    adminMfaGuard = new AdminMfaGuard();
  });

  it('rejects MFA setup for non-admin users with ForbiddenException', async () => {
    await expect(authService.setupAdminMfa('cust-1')).rejects.toThrow(ForbiddenException);
  });

  it('generates otpauth QR URI, verifies valid TOTP code, and sets mfaVerified = true', async () => {
    const setup = await authService.setupAdminMfa('admin-1');
    expect(setup.qrUri).toMatch(/^otpauth:\/\/totp\//);
    expect(setup.secret).toBeTruthy();

    // Invalid code must fail and keep mfaVerified false
    await expect(
      authService.verifyAdminMfa('admin-1', 'admin-sess-1', '000000'),
    ).rejects.toThrow(UnauthorizedException);
    expect(sessions.get('admin-sess-1').mfaVerified).toBe(false);

    // Valid TOTP code succeeds and sets mfaVerified = true
    const validCode = generateSync({ secret: setup.secret });
    const res = await authService.verifyAdminMfa('admin-1', 'admin-sess-1', validCode);
    expect(res).toEqual({ verified: true, mfaVerified: true });
    expect(sessions.get('admin-sess-1').mfaVerified).toBe(true);
  });

  it('AdminMfaGuard blocks admin routes when mfaVerified = false and allows when true', () => {
    const makeCtx = (user: any): ExecutionContext =>
      ({
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      }) as unknown as ExecutionContext;

    expect(() =>
      adminMfaGuard.canActivate(
        makeCtx({ userId: 'admin-1', role: 'admin', sessionId: 's1', mfaVerified: false }),
      ),
    ).toThrow(ForbiddenException);

    expect(() =>
      adminMfaGuard.canActivate(
        makeCtx({ userId: 'cust-1', role: 'customer', sessionId: 's2', mfaVerified: true }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      adminMfaGuard.canActivate(
        makeCtx({ userId: 'admin-1', role: 'admin', sessionId: 's1', mfaVerified: true }),
      ),
    ).toBe(true);
  });
});
