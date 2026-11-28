import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UnauthorizedException, ExecutionContext, CallHandler } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../src/auth/services/auth.service';
import { OtpStore } from '../src/auth/services/otp-store.service';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { DeviceContextInterceptor } from '../src/auth/interceptors/device-context.interceptor';

describe('Task 11: JWT Token Rotation, Session Revocation & Device Context', () => {
  let sessions: Map<string, any>;
  let users: Map<string, any>;
  let devices: Map<string, any>;
  let mockUserRepo: any;
  let mockProfileRepo: any;
  let mockDeviceRepo: any;
  let mockSessionRepo: any;
  let mockJwtService: any;
  let authService: AuthService;
  let jwtAuthGuard: JwtAuthGuard;
  let deviceContextInterceptor: DeviceContextInterceptor;

  beforeEach(() => {
    sessions = new Map();
    users = new Map([
      ['user-1', { id: 'user-1', phoneE164: '+919999900001', role: 'customer', status: 'active' }],
    ]);
    devices = new Map();

    mockUserRepo = {
      findOne: vi.fn(({ where }) => Promise.resolve(users.get(where.id) ?? null)),
      create: vi.fn((data) => ({ id: 'user-1', ...data })),
      save: vi.fn((data) => {
        users.set(data.id, data);
        return Promise.resolve(data);
      }),
    };
    mockProfileRepo = {
      create: vi.fn((d) => d),
      save: vi.fn((d) => Promise.resolve(d)),
    };
    mockDeviceRepo = {
      findOne: vi.fn(({ where }) => {
        for (const d of devices.values()) {
          if (d.userId === where.userId && d.deviceFingerprint === where.deviceFingerprint) {
            return Promise.resolve(d);
          }
        }
        return Promise.resolve(null);
      }),
      create: vi.fn((data) => ({ id: 'device-1', ...data })),
      save: vi.fn((data) => {
        devices.set(data.id, data);
        return Promise.resolve(data);
      }),
    };
    mockSessionRepo = {
      findOne: vi.fn(({ where }) => {
        const s = sessions.get(where.id);
        if (!s) return Promise.resolve(null);
        if (where.userId && s.userId !== where.userId) return Promise.resolve(null);
        return Promise.resolve({ ...s, user: users.get(s.userId) });
      }),
      create: vi.fn((data) => ({ ...data })),
      save: vi.fn((data) => {
        sessions.set(data.id, { ...data });
        return Promise.resolve({ ...data });
      }),
      update: vi.fn(({ id }, patch) => {
        const s = sessions.get(id);
        if (s) sessions.set(id, { ...s, ...patch });
        return Promise.resolve({ affected: s ? 1 : 0 });
      }),
    };
    mockJwtService = {
      sign: vi.fn((payload) => `jwt.${payload.sessionId}`),
      verifyAsync: vi.fn((token: string) => {
        if (!token.startsWith('jwt.')) return Promise.reject(new Error('bad token'));
        const sessionId = token.slice(4);
        return Promise.resolve({
          sub: 'user-1',
          phone: '+919999900001',
          role: 'customer',
          deviceId: 'device-1',
          sessionId,
        });
      }),
    };

    authService = new AuthService(
      mockUserRepo,
      mockProfileRepo,
      mockDeviceRepo,
      mockSessionRepo,
      { sendSms: vi.fn() },
      new OtpStore(),
      mockJwtService,
    );
    jwtAuthGuard = new JwtAuthGuard(mockJwtService, mockSessionRepo);
    deviceContextInterceptor = new DeviceContextInterceptor(mockDeviceRepo, mockSessionRepo);
  });

  it('rotates refresh token, invalidates old session, and issues new pair', async () => {
    const oldSessionId = 'sess-old';
    const rawSecret = 'secret123';
    const oldRefreshToken = `${oldSessionId}.${rawSecret}`;
    const hash = await bcrypt.hash(oldRefreshToken, 10);

    const future = new Date(Date.now() + 86400_000);
    sessions.set(oldSessionId, {
      id: oldSessionId,
      userId: 'user-1',
      deviceId: 'device-1',
      refreshTokenHash: hash,
      mfaVerified: false,
      revokedAt: null,
      expiresAt: future,
    });

    const rotated = await authService.refreshToken({ refreshToken: oldRefreshToken });

    expect(rotated.tokens.accessToken).toMatch(/^jwt\./);
    expect(rotated.tokens.refreshToken).not.toBe(oldRefreshToken);
    expect(sessions.get(oldSessionId).revokedAt).toBeInstanceOf(Date);

    // Reusing the old refresh token must fail with 401
    await expect(authService.refreshToken({ refreshToken: oldRefreshToken })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('revokes session and JwtAuthGuard rejects subsequent access token use with 401', async () => {
    const sessionId = 'sess-active';
    sessions.set(sessionId, {
      id: sessionId,
      userId: 'user-1',
      deviceId: 'device-1',
      refreshTokenHash: 'hash',
      mfaVerified: false,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400_000),
    });

    const makeContext = (token: string): ExecutionContext =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({
            headers: { authorization: `Bearer ${token}` },
          }),
        }),
      }) as unknown as ExecutionContext;

    // Before revocation: guard allows request
    await expect(jwtAuthGuard.canActivate(makeContext(`jwt.${sessionId}`))).resolves.toBe(true);

    // Revoke session
    const res = await authService.revokeSession('user-1', sessionId);
    expect(res.success).toBe(true);
    expect(sessions.get(sessionId).revokedAt).toBeInstanceOf(Date);

    // After revocation: guard rejects with UnauthorizedException (401)
    await expect(jwtAuthGuard.canActivate(makeContext(`jwt.${sessionId}`))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('DeviceContextInterceptor extracts fingerprint header and links device to session', async () => {
    const sessionId = 'sess-dev';
    sessions.set(sessionId, {
      id: sessionId,
      userId: 'user-1',
      deviceId: null,
      refreshTokenHash: 'hash',
      mfaVerified: false,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400_000),
    });

    const req: any = {
      headers: {
        'x-device-fingerprint': 'fp-pixel-8',
        'x-device-platform': 'android',
        'user-agent': 'LocalCrewApp/1.0',
      },
      socket: { remoteAddress: '127.0.0.1' },
      user: {
        userId: 'user-1',
        phone: '+919999900001',
        role: 'customer',
        sessionId,
        mfaVerified: false,
      },
    };

    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => of('ok') };

    const obs = await deviceContextInterceptor.intercept(ctx, next);
    const val = await lastValueFrom(obs);

    expect(val).toBe('ok');
    expect(req.deviceContext.deviceFingerprint).toBe('fp-pixel-8');
    expect(req.deviceContext.platform).toBe('android');
    expect(sessions.get(sessionId).deviceId).toBe('device-1');
  });
});
