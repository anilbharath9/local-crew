import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from './entities/user.entity';
import { UserProfile } from './entities/user-profile.entity';
import { Device } from './entities/device.entity';
import { Session } from './entities/session.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './services/auth.service';
import { OtpStore } from './services/otp-store.service';
import { SMS_PROVIDER } from './providers/sms.provider.interface';
import { StubSmsProvider } from './providers/stub-sms.provider';
import { Msg91SmsProvider } from './providers/msg91-sms.provider';
import { TwilioSmsProvider } from './providers/twilio-sms.provider';
import { resolveSmsProvider } from './providers/sms.provider.factory';
import { SNA_PROVIDER } from './providers/sna.provider.interface';
import { OTPlessSnaProvider } from './providers/otpless-sna.provider';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AdminMfaGuard } from './guards/admin-mfa.guard';
import { RolesGuard } from './guards/roles.guard';
import { RequiresEnrollmentGuard } from './guards/requires-enrollment.guard';
import { DeviceContextInterceptor } from './interceptors/device-context.interceptor';
import { Partner } from '../partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserProfile,
      Device,
      Session,
      Partner,
      PartnerServiceEnrollment,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_ACCESS_SECRET', 'dev-access-secret-32-chars-long-minimum'),
        signOptions: { expiresIn: '15m' },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpStore,
    JwtAuthGuard,
    AdminMfaGuard,
    RolesGuard,
    RequiresEnrollmentGuard,
    DeviceContextInterceptor,
    StubSmsProvider,
    Msg91SmsProvider,
    TwilioSmsProvider,
    {
      provide: SMS_PROVIDER,
      inject: [ConfigService, StubSmsProvider, Msg91SmsProvider, TwilioSmsProvider],
      useFactory: resolveSmsProvider,
    },
    {
      provide: SNA_PROVIDER,
      useClass: OTPlessSnaProvider,
    },
  ],
  exports: [
    AuthService,
    JwtModule,
    TypeOrmModule,
    JwtAuthGuard,
    AdminMfaGuard,
    RolesGuard,
    RequiresEnrollmentGuard,
    DeviceContextInterceptor,
    SMS_PROVIDER,
  ],
})
export class AuthModule {}
