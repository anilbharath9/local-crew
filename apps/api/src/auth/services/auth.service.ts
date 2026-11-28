import {
  Injectable,
  Inject,
  Optional,
  HttpException,
  HttpStatus,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { User } from '../entities/user.entity';
import { UserProfile } from '../entities/user-profile.entity';
import { Device } from '../entities/device.entity';
import { Session } from '../entities/session.entity';
import { SMS_PROVIDER, SmsProvider } from '../providers/sms.provider.interface';
import { SNA_PROVIDER, SnaProvider } from '../providers/sna.provider.interface';
import { OtpStore } from './otp-store.service';
import { RequestOtpDto, VerifyOtpDto } from '../dto/otp.dto';
import { RefreshTokenDto } from '../dto/session.dto';
import { InitiateSnaDto, VerifySnaDto } from '../dto/sna.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserProfile)
    private readonly userProfileRepository: Repository<UserProfile>,
    @InjectRepository(Device)
    private readonly deviceRepository: Repository<Device>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @Inject(SMS_PROVIDER)
    private readonly smsProvider: SmsProvider,
    private readonly otpStore: OtpStore,
    private readonly jwtService: JwtService,
    @Optional()
    @Inject(SNA_PROVIDER)
    private readonly snaProvider?: SnaProvider,
  ) { }

  /**
   * Request OTP for a phone number with rate-limiting and hashing
   */
  async requestOtp(dto: RequestOtpDto): Promise<{ success: boolean; message: string }> {
    const record = await this.otpStore.getRecord(dto.phone);

    // Rate limit check: block if max attempts exceeded within 10 min window (Req 2.4)
    if (record && record.attempts >= OtpStore.MAX_ATTEMPTS) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Too many failed verification attempts. Please try again after 10 minutes.',
          correlationId: crypto.randomUUID(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hash = await bcrypt.hash(otp, 10);

    await this.otpStore.setOtp(dto.phone, hash);

    await this.smsProvider.sendSms({
      to: dto.phone,
      message: `Your Local Crew verification code is: ${otp}. Valid for 10 minutes.`,
    });

    return {
      success: true,
      message: 'OTP sent successfully',
    };
  }

  /**
   * Verify OTP, provision user/device, and generate JWT access + refresh tokens
   */
  async verifyOtp(
    dto: VerifyOtpDto,
    context?: { ip?: string; userAgent?: string },
  ): Promise<{
    user: { id: string; phoneE164: string; role: string };
    tokens: { accessToken: string; refreshToken: string; expiresIn: number; tokenType: string };
  }> {
    const record = await this.otpStore.getRecord(dto.phone);

    if (!record) {
      throw new UnauthorizedException({
        code: 'INVALID_OTP',
        message: 'OTP has expired or was never requested. Please request a new OTP.',
        correlationId: crypto.randomUUID(),
      });
    }

    // Brute force defense: check if already blocked (Req 2.4)
    if (record.attempts >= OtpStore.MAX_ATTEMPTS) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Too many failed verification attempts. Account temporarily locked for 10 minutes.',
          correlationId: crypto.randomUUID(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isValid = await bcrypt.compare(dto.otp, record.hash);
    if (!isValid) {
      const attempts = await this.otpStore.recordFailedAttempt(dto.phone);
      if (attempts >= OtpStore.MAX_ATTEMPTS) {
        throw new HttpException(
          {
            code: 'RATE_LIMITED',
            message: 'Too many failed verification attempts. Account temporarily locked for 10 minutes.',
            correlationId: crypto.randomUUID(),
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new UnauthorizedException({
        code: 'INVALID_OTP',
        message: `Invalid OTP code. ${OtpStore.MAX_ATTEMPTS - attempts} attempts remaining.`,
        correlationId: crypto.randomUUID(),
      });
    }

    // On successful verify, reset the counter
    await this.otpStore.reset(dto.phone);

    return this.issueSessionForUser(
      dto.phone,
      {
        deviceFingerprint: dto.deviceFingerprint,
        platform: dto.platform,
        pushToken: dto.pushToken,
      },
      context,
    );
  }

  /**
   * Attempt Silent Network Authentication (SNA); falls back to SMS OTP when unsupported or on failure
   */
  async attemptSna(dto: InitiateSnaDto): Promise<{
    method: 'sna' | 'sms_otp';
    fallback: boolean;
    redirectUrl?: string;
    state?: string;
    message: string;
  }> {
    if (this.snaProvider) {
      try {
        const result = await this.snaProvider.initiate(dto.phone);
        if (result.supported) {
          return {
            method: 'sna',
            fallback: false,
            redirectUrl: result.redirectUrl,
            state: result.state,
            message: 'SNA initiated',
          };
        }
      } catch {
        // Fall through to SMS OTP fallback
      }
    }

    await this.requestOtp({ phone: dto.phone });
    return {
      method: 'sms_otp',
      fallback: true,
      message: 'SNA unavailable; SMS OTP sent as fallback',
    };
  }

  /**
   * Verify SNA token; falls back to SMS OTP if SNA verification fails
   */
  async verifySna(
    dto: VerifySnaDto,
    context?: { ip?: string; userAgent?: string },
  ): Promise<
    | {
      verified: true;
      fallback: false;
      user: { id: string; phoneE164: string; role: string };
      tokens: { accessToken: string; refreshToken: string; expiresIn: number; tokenType: string };
    }
    | {
      verified: false;
      fallback: true;
      method: 'sms_otp';
      message: string;
    }
  > {
    if (this.snaProvider) {
      try {
        const result = await this.snaProvider.verify(dto.snaToken, dto.state);
        if (result.verified && result.phoneE164) {
          const issued = await this.issueSessionForUser(
            result.phoneE164,
            {
              deviceFingerprint: dto.deviceFingerprint,
              platform: dto.platform,
              pushToken: dto.pushToken,
            },
            context,
          );
          return {
            verified: true,
            fallback: false,
            ...issued,
          };
        }
      } catch {
        // Fall through to SMS OTP fallback
      }
    }

    await this.requestOtp({ phone: dto.phone });
    return {
      verified: false,
      fallback: true,
      method: 'sms_otp',
      message: 'SNA verification failed; SMS OTP sent as fallback',
    };
  }

  private async issueSessionForUser(
    phoneE164: string,
    deviceInfo: {
      deviceFingerprint: string;
      platform: 'android' | 'ios' | 'web';
      pushToken?: string;
    },
    context?: { ip?: string; userAgent?: string },
  ) {
    // 1. Find or create user
    let user = await this.userRepository.findOne({ where: { phoneE164 } });
    if (!user) {
      user = this.userRepository.create({
        phoneE164,
        role: 'customer',
        status: 'active',
      });
      user = await this.userRepository.save(user);

      // Create initial empty profile
      const profile = this.userProfileRepository.create({
        userId: user.id,
        preferences: {},
      });
      await this.userProfileRepository.save(profile);
    }

    // 2. Register or update device
    let device = await this.deviceRepository.findOne({
      where: { userId: user.id, deviceFingerprint: deviceInfo.deviceFingerprint },
    });
    if (!device) {
      device = this.deviceRepository.create({
        userId: user.id,
        deviceFingerprint: deviceInfo.deviceFingerprint,
        platform: deviceInfo.platform,
        pushToken: deviceInfo.pushToken,
        lastSeenAt: new Date(),
      });
    } else {
      device.lastSeenAt = new Date();
      if (deviceInfo.pushToken) device.pushToken = deviceInfo.pushToken;
    }
    device = await this.deviceRepository.save(device);

    // 3. Create session row & generate rotated token pair
    const sessionId = crypto.randomUUID();
    const rawSecret = crypto.randomBytes(40).toString('hex');
    const refreshToken = `${sessionId}.${rawSecret}`;
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30-day session

    const session = this.sessionRepository.create({
      id: sessionId,
      userId: user.id,
      deviceId: device.id,
      refreshTokenHash,
      ipAddress: context?.ip || null,
      userAgent: context?.userAgent || null,
      mfaVerified: false,
      expiresAt,
    });
    const savedSession = await this.sessionRepository.save(session);

    const accessTokenPayload = {
      sub: user.id,
      phone: user.phoneE164,
      role: user.role,
      deviceId: device.id,
      sessionId: savedSession.id,
    };
    const accessToken = this.jwtService.sign(accessTokenPayload, {
      expiresIn: '15m',
    });

    return {
      user: {
        id: user.id,
        phoneE164: user.phoneE164,
        role: user.role,
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: 15 * 60, // 15 mins
        tokenType: 'Bearer',
      },
    };
  }

  /**
   * Rotate refresh token and issue a fresh access + refresh token pair
   */
  async refreshToken(
    dto: RefreshTokenDto,
    context?: { ip?: string; userAgent?: string },
  ): Promise<{
    tokens: { accessToken: string; refreshToken: string; expiresIn: number; tokenType: string };
  }> {
    const dotIndex = dto.refreshToken.indexOf('.');
    if (dotIndex <= 0) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is malformed',
        correlationId: crypto.randomUUID(),
      });
    }

    const sessionId = dto.refreshToken.slice(0, dotIndex);
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: { user: true },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: 'Session has been revoked or expired',
        correlationId: crypto.randomUUID(),
      });
    }

    const isMatch = await bcrypt.compare(dto.refreshToken, session.refreshTokenHash);
    if (!isMatch) {
      // Token reuse / tampering defense: revoke the compromised session
      session.revokedAt = new Date();
      await this.sessionRepository.save(session);
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Invalid refresh token',
        correlationId: crypto.randomUUID(),
      });
    }

    const user =
      session.user ||
      (await this.userRepository.findOne({ where: { id: session.userId } }));
    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: 'User associated with session no longer exists',
        correlationId: crypto.randomUUID(),
      });
    }

    // Invalidate old session (rotation)
    session.revokedAt = new Date();
    await this.sessionRepository.save(session);

    // Issue new session and token pair
    const newSessionId = crypto.randomUUID();
    const newSecret = crypto.randomBytes(40).toString('hex');
    const newRefreshToken = `${newSessionId}.${newSecret}`;
    const newRefreshTokenHash = await bcrypt.hash(newRefreshToken, 10);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    const newSession = this.sessionRepository.create({
      id: newSessionId,
      userId: user.id,
      deviceId: session.deviceId ?? null,
      refreshTokenHash: newRefreshTokenHash,
      ipAddress: context?.ip ?? session.ipAddress ?? null,
      userAgent: context?.userAgent ?? session.userAgent ?? null,
      mfaVerified: session.mfaVerified,
      expiresAt,
    });
    const savedNewSession = await this.sessionRepository.save(newSession);

    const accessToken = this.jwtService.sign(
      {
        sub: user.id,
        phone: user.phoneE164,
        role: user.role,
        deviceId: savedNewSession.deviceId ?? undefined,
        sessionId: savedNewSession.id,
      },
      { expiresIn: '15m' },
    );

    return {
      tokens: {
        accessToken,
        refreshToken: newRefreshToken,
        expiresIn: 15 * 60,
        tokenType: 'Bearer',
      },
    };
  }

  /**
   * Revoke an active session so subsequent token use returns 401
   */
  async revokeSession(
    userId: string,
    sessionId: string,
  ): Promise<{ success: boolean; revokedAt: string }> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new UnauthorizedException({
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found',
        correlationId: crypto.randomUUID(),
      });
    }

    if (!session.revokedAt) {
      session.revokedAt = new Date();
      await this.sessionRepository.save(session);
    }

    return {
      success: true,
      revokedAt: session.revokedAt.toISOString(),
    };
  }

  /**
   * Generate a TOTP secret and QR URI for an admin user (Req 2.5, 49.5)
   */
  async setupAdminMfa(
    userId: string,
  ): Promise<{ qrUri: string; secret: string; issuer: string }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || user.role !== 'admin') {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message: 'Only admin users can configure Admin MFA',
        correlationId: crypto.randomUUID(),
      });
    }

    const secret = generateSecret();
    const issuer = 'Local Crew Admin';
    const label = user.email || user.phoneE164;
    const qrUri = generateURI({ issuer, label, secret });

    let profile = await this.userProfileRepository.findOne({ where: { userId: user.id } });
    if (!profile) {
      profile = this.userProfileRepository.create({
        userId: user.id,
        preferences: { mfaTotpSecret: secret },
      });
    } else {
      profile.preferences = {
        ...(profile.preferences || {}),
        mfaTotpSecret: secret,
      };
    }
    await this.userProfileRepository.save(profile);

    return { qrUri, secret, issuer };
  }

  /**
   * Verify TOTP code and mark the admin session as mfa_verified = true
   */
  async verifyAdminMfa(
    userId: string,
    sessionId: string,
    code: string,
  ): Promise<{ verified: boolean; mfaVerified: boolean }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || user.role !== 'admin') {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message: 'Only admin users can verify Admin MFA',
        correlationId: crypto.randomUUID(),
      });
    }

    const profile = await this.userProfileRepository.findOne({ where: { userId: user.id } });
    const secret = profile?.preferences?.mfaTotpSecret as string | undefined;
    if (!secret) {
      throw new BadRequestException({
        code: 'MFA_NOT_CONFIGURED',
        message: 'Admin MFA has not been set up for this account',
        correlationId: crypto.randomUUID(),
      });
    }

    const result = verifySync({ token: code, secret });
    if (!result.valid) {
      throw new UnauthorizedException({
        code: 'INVALID_MFA_CODE',
        message: 'Invalid TOTP verification code',
        correlationId: crypto.randomUUID(),
      });
    }

    await this.sessionRepository.update({ id: sessionId, userId }, { mfaVerified: true });

    return { verified: true, mfaVerified: true };
  }
}
