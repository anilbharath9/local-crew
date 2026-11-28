import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PartnerModule } from '../partner/partner.module';
import { ActivityEvent } from '../common/entities/activity-event.entity';
import { VerificationCase } from './entities/verification-case.entity';
import { VerificationDocument } from './entities/verification-document.entity';
import { VerificationReview } from './entities/verification-review.entity';
import { CredentialExpiry } from './entities/credential-expiry.entity';
import { DIGILOCKER_PROVIDER } from './providers/digilocker.provider.interface';
import { StubDigiLockerProvider } from './providers/stub-digilocker.provider';
import { GSTIN_VERIFICATION_PROVIDER } from './providers/gstin.provider.interface';
import { StubGstinVerificationProvider } from './providers/stub-gstin.provider';
import { DRIVING_LICENSE_PROVIDER } from './providers/driving-license.provider.interface';
import { StubDrivingLicenseProvider } from './providers/stub-driving-license.provider';
import { FACE_MATCHER_PROVIDER } from './providers/face-matcher.provider.interface';
import { StubFaceMatcherProvider } from './providers/stub-face-matcher.provider';
import { DrivingLicenseController } from './driving-license.controller';
import { FaceLivenessController } from './face-liveness.controller';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VerificationCase,
      VerificationDocument,
      VerificationReview,
      CredentialExpiry,
      ActivityEvent,
    ]),
    AuthModule,
    CatalogModule,
    PartnerModule,
  ],
  controllers: [
    VerificationController,
    DrivingLicenseController,
    FaceLivenessController,
  ],
  providers: [
    VerificationService,
    {
      provide: DIGILOCKER_PROVIDER,
      useClass: StubDigiLockerProvider,
    },
    {
      provide: GSTIN_VERIFICATION_PROVIDER,
      useClass: StubGstinVerificationProvider,
    },
    {
      provide: DRIVING_LICENSE_PROVIDER,
      useClass: StubDrivingLicenseProvider,
    },
    {
      provide: FACE_MATCHER_PROVIDER,
      useClass: StubFaceMatcherProvider,
    },
  ],
  exports: [TypeOrmModule, VerificationService],
})
export class VerificationModule {}
