import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from '../src/auth/services/auth.service';
import { OtpStore } from '../src/auth/services/otp-store.service';
import { SmsProvider } from '../src/auth/providers/sms.provider.interface';
import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

describe('AuthService - OTP Brute-Force Defense (Task 10.1)', () => {
  let authService: AuthService;
  let otpStore: OtpStore;
  let mockSmsProvider: SmsProvider;
  let mockUserRepo: any;
  let mockProfileRepo: any;
  let mockDeviceRepo: any;
  let mockSessionRepo: any;
  let mockJwtService: any;

  const testPhone = '+919999900001';

  beforeEach(() => {
    otpStore = new OtpStore();
    mockSmsProvider = {
      sendSms: vi.fn().mockResolvedValue({ success: true, messageId: 'msg_1' }),
    };
    mockUserRepo = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'user_uuid_1', ...data })),
      save: vi.fn((data) => Promise.resolve({ id: 'user_uuid_1', ...data })),
    };
    mockProfileRepo = {
      create: vi.fn((data) => data),
      save: vi.fn((data) => Promise.resolve(data)),
    };
    mockDeviceRepo = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'device_uuid_1', ...data })),
      save: vi.fn((data) => Promise.resolve({ id: 'device_uuid_1', ...data })),
    };
    mockSessionRepo = {
      create: vi.fn((data) => ({ id: 'session_uuid_1', ...data })),
      save: vi.fn((data) => Promise.resolve({ id: 'session_uuid_1', ...data })),
    };
    mockJwtService = {
      sign: vi.fn().mockReturnValue('mocked.jwt.token'),
    };

    authService = new AuthService(
      mockUserRepo,
      mockProfileRepo,
      mockDeviceRepo,
      mockSessionRepo,
      mockSmsProvider,
      otpStore,
      mockJwtService,
    );
  });

  it('assert that after 5 failed attempts the 6th is rejected with RATE_LIMITED (429)', async () => {
    // 1. Setup known OTP
    const correctOtp = '123456';
    const hash = await bcrypt.hash(correctOtp, 10);
    await otpStore.setOtp(testPhone, hash);

    const wrongOtpDto = {
      phone: testPhone,
      otp: '000000',
      deviceFingerprint: 'dfp_1',
      platform: 'android' as const,
    };

    // 2. Perform 4 failed attempts - each throws UnauthorizedException (401)
    for (let i = 1; i <= 4; i++) {
      await expect(authService.verifyOtp(wrongOtpDto)).rejects.toThrow(UnauthorizedException);
    }

    // 3. 5th failed attempt reaches max limit and throws RATE_LIMITED (429)
    await expect(authService.verifyOtp(wrongOtpDto)).rejects.toThrow(HttpException);
    try {
      await authService.verifyOtp(wrongOtpDto);
    } catch (err: any) {
      expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(err.getResponse().code).toBe('RATE_LIMITED');
    }

    // 4. 6th attempt is directly blocked as RATE_LIMITED even before hash comparison
    try {
      await authService.verifyOtp(wrongOtpDto);
    } catch (err: any) {
      expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(err.getResponse().code).toBe('RATE_LIMITED');
    }
  });

  it('assert that a successful verify before the limit resets the counter', async () => {
    // 1. Setup known OTP
    const correctOtp = '654321';
    const hash = await bcrypt.hash(correctOtp, 10);
    await otpStore.setOtp(testPhone, hash);

    // 2. Perform 2 failed attempts
    const wrongDto = {
      phone: testPhone,
      otp: '000000',
      deviceFingerprint: 'dfp_1',
      platform: 'android' as const,
    };
    await expect(authService.verifyOtp(wrongDto)).rejects.toThrow(UnauthorizedException);
    await expect(authService.verifyOtp(wrongDto)).rejects.toThrow(UnauthorizedException);

    const recordBefore = await otpStore.getRecord(testPhone);
    expect(recordBefore?.attempts).toBe(2);

    // 3. Successful verify with correct OTP
    const correctDto = {
      phone: testPhone,
      otp: correctOtp,
      deviceFingerprint: 'dfp_1',
      platform: 'android' as const,
    };
    const result = await authService.verifyOtp(correctDto);
    expect(result.tokens.accessToken).toBe('mocked.jwt.token');

    // 4. Record is cleared / reset
    const recordAfter = await otpStore.getRecord(testPhone);
    expect(recordAfter).toBeNull();
  });
});
