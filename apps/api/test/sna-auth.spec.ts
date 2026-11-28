import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from '../src/auth/services/auth.service';
import { OtpStore } from '../src/auth/services/otp-store.service';
import { OTPlessSnaProvider } from '../src/auth/providers/otpless-sna.provider';
import { SnaProvider } from '../src/auth/providers/sna.provider.interface';

describe('Task 12: SNA Authentication & SMS OTP Fallback', () => {
  let mockSmsProvider: any;
  let mockUserRepo: any;
  let mockProfileRepo: any;
  let mockDeviceRepo: any;
  let mockSessionRepo: any;
  let mockJwtService: any;

  const createService = (snaProvider?: SnaProvider) =>
    new AuthService(
      mockUserRepo,
      mockProfileRepo,
      mockDeviceRepo,
      mockSessionRepo,
      mockSmsProvider,
      new OtpStore(),
      mockJwtService,
      snaProvider,
    );

  beforeEach(() => {
    mockSmsProvider = {
      sendSms: vi.fn().mockResolvedValue({ success: true, messageId: 'sms-1' }),
    };
    mockUserRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d) => ({ id: 'user-1', ...d })),
      save: vi.fn((d) => Promise.resolve({ id: 'user-1', ...d })),
    };
    mockProfileRepo = {
      create: vi.fn((d) => d),
      save: vi.fn((d) => Promise.resolve(d)),
    };
    mockDeviceRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d) => ({ id: 'dev-1', ...d })),
      save: vi.fn((d) => Promise.resolve({ id: 'dev-1', ...d })),
    };
    mockSessionRepo = {
      create: vi.fn((d) => d),
      save: vi.fn((d) => Promise.resolve(d)),
    };
    mockJwtService = {
      sign: vi.fn().mockReturnValue('mock.jwt.token'),
    };
  });

  it('OTPlessSnaProvider stub returns supported: false and triggers SMS OTP fallback', async () => {
    const authService = createService(new OTPlessSnaProvider());

    const result = await authService.attemptSna({ phone: '+919999900001' });

    expect(result.method).toBe('sms_otp');
    expect(result.fallback).toBe(true);
    expect(mockSmsProvider.sendSms).toHaveBeenCalledTimes(1);
    expect(mockSmsProvider.sendSms).toHaveBeenCalledWith(
      expect.objectContaining({ to: '+919999900001' }),
    );
  });

  it('returns SNA redirectUrl when SnaProvider reports supported: true', async () => {
    const supportedSna: SnaProvider = {
      initiate: vi.fn().mockResolvedValue({
        supported: true,
        redirectUrl: 'https://otpless.example/auth',
        state: 'state-123',
      }),
      verify: vi.fn(),
    };
    const authService = createService(supportedSna);

    const result = await authService.attemptSna({ phone: '+919999900001' });

    expect(result.method).toBe('sna');
    expect(result.fallback).toBe(false);
    expect(result.redirectUrl).toBe('https://otpless.example/auth');
    expect(mockSmsProvider.sendSms).not.toHaveBeenCalled();
  });

  it('verifySna falls back to SMS OTP when stub returns verified: false, and issues tokens when verified: true', async () => {
    const stubAuth = createService(new OTPlessSnaProvider());
    const fallbackRes = await stubAuth.verifySna({
      phone: '+919999900001',
      snaToken: 'tok-1',
      deviceFingerprint: 'fp-1',
      platform: 'android',
    });

    expect(fallbackRes.verified).toBe(false);
    expect(fallbackRes.fallback).toBe(true);
    expect(mockSmsProvider.sendSms).toHaveBeenCalledTimes(1);

    const successSna: SnaProvider = {
      initiate: vi.fn(),
      verify: vi.fn().mockResolvedValue({ verified: true, phoneE164: '+919999900001' }),
    };
    const okAuth = createService(successSna);
    const okRes = await okAuth.verifySna({
      phone: '+919999900001',
      snaToken: 'tok-valid',
      deviceFingerprint: 'fp-1',
      platform: 'android',
    });

    expect(okRes.verified).toBe(true);
    if (okRes.verified) {
      expect(okRes.tokens.accessToken).toBe('mock.jwt.token');
    }
  });
});
