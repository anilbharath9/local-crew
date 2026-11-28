import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { PartnerModule } from '../partner/partner.module';
import { LeadModule } from '../lead/lead.module';
import { BookingModule } from '../booking/booking.module';
import { CatalogModule } from '../catalog/catalog.module';
import { VerificationModule } from '../verification/verification.module';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';
import { Partner } from '../partner/entities/partner.entity';
import { Lead } from '../lead/entities/lead.entity';
import { CallbackRequest } from '../lead/entities/callback-request.entity';
import { Booking } from '../booking/entities/booking.entity';
import { ChatRoom } from '../chat/entities/chat-room.entity';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { AdminVerificationService } from './admin-verification.service';
import { AdminVerificationController } from './admin-verification.controller';
import { AdminAuditEvent } from './entities/admin-audit-event.entity';
import { PlatformConfig } from './entities/platform-config.entity';
import { ChatModule } from '../chat/chat.module';
import { AdminSupportController } from './admin-support.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdminAuditEvent,
      PartnerServiceEnrollment,
      PlatformConfig,
      Partner,
      Lead,
      CallbackRequest,
      Booking,
      ChatRoom,
    ]),
    AuthModule,
    PartnerModule,
    LeadModule,
    BookingModule,
    CatalogModule,
    VerificationModule,
    ChatModule,
  ],
  controllers: [DashboardController, AdminVerificationController, AdminSupportController],
  providers: [DashboardService, AdminVerificationService],
  exports: [DashboardService, AdminVerificationService],
})
export class AdminModule {}
