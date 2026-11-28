import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PartnerModule } from '../partner/partner.module';
import { SearchModule } from '../search/search.module';
import { BookingModule } from '../booking/booking.module';
import { NotificationModule } from '../notification/notification.module';
import { User } from '../auth/entities/user.entity';
import { ActivityEvent } from '../common/entities/activity-event.entity';
import { Partner } from '../partner/entities/partner.entity';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { ServiceCategory } from '../catalog/entities/service-category.entity';
import { Booking } from '../booking/entities/booking.entity';
import { Lead } from './entities/lead.entity';
import { LeadRouting } from './entities/lead-routing.entity';
import { LeadResponse } from './entities/lead-response.entity';
import { Quote } from './entities/quote.entity';
import { CallbackRequest } from './entities/callback-request.entity';
import { ContactView } from './entities/contact-view.entity';
import { LeadService } from './lead.service';
import { LeadController } from './lead.controller';
import { PartnerLeadsController } from './partner-leads.controller';
import { ContactViewService } from './contact-view.service';
import { ContactViewController } from './contact-view.controller';
import { CallbackService } from './callback.service';
import { CallbackController } from './callback.controller';
import { ContactConfirmationService } from './contact-confirmation.service';
import {
  CONTACT_CONFIRMATION_NUDGE_QUEUE,
  ContactConfirmationNudgeJob,
} from './contact-confirmation-nudge.job';
import {
  STUCK_BOOKING_STATUS_QUEUE,
  StuckBookingStatusReminderJob,
} from './stuck-booking-status.job';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Lead,
      LeadRouting,
      LeadResponse,
      Quote,
      CallbackRequest,
      ContactView,
      ActivityEvent,
      Partner,
      ServiceListing,
      ServiceCategory,
      Booking,
      User,
    ]),
    BullModule.registerQueue(
      { name: CONTACT_CONFIRMATION_NUDGE_QUEUE },
      { name: STUCK_BOOKING_STATUS_QUEUE },
    ),
    AuthModule,
    CatalogModule,
    PartnerModule,
    SearchModule,
    forwardRef(() => BookingModule),
    NotificationModule,
  ],
  controllers: [
    LeadController,
    PartnerLeadsController,
    ContactViewController,
    CallbackController,
  ],
  providers: [
    LeadService,
    ContactViewService,
    CallbackService,
    ContactConfirmationService,
    ContactConfirmationNudgeJob,
    StuckBookingStatusReminderJob,
  ],
  exports: [
    LeadService,
    ContactViewService,
    CallbackService,
    ContactConfirmationService,
    TypeOrmModule,
  ],
})
export class LeadModule {}
