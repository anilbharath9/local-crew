import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { Partner } from './entities/partner.entity';
import { Organization } from './entities/organization.entity';
import { PartnerServiceEnrollment } from './entities/partner-service-enrollment.entity';
import { OrganizationMembership } from './entities/organization-membership.entity';
import { PartnerDutySession } from './entities/partner-duty-session.entity';
import { OnboardingService } from './onboarding.service';
import { OnboardingController } from './onboarding.controller';
import { DutyService } from './duty.service';
import { DutyController } from './duty.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Partner,
      Organization,
      PartnerServiceEnrollment,
      OrganizationMembership,
      PartnerDutySession,
    ]),
    AuthModule,
    CatalogModule,
  ],
  controllers: [OnboardingController, DutyController],
  providers: [OnboardingService, DutyService],
  exports: [TypeOrmModule, OnboardingService, DutyService],
})
export class PartnerModule {}
