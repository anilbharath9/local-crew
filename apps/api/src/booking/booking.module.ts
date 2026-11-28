import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PartnerModule } from '../partner/partner.module';
import { AvailabilityModule } from '../availability/availability.module';
import { FinanceModule } from '../finance/finance.module';
import { Booking } from './entities/booking.entity';
import { BookingAssignment } from './entities/booking-assignment.entity';
import { BookingStatusEvent } from './entities/booking-status-event.entity';
import { WorkSession } from './entities/work-session.entity';
import { TimeAdjustment } from './entities/time-adjustment.entity';
import { RecurringBookingPlan } from './entities/recurring-booking-plan.entity';
import { BookingArrivalToken } from './entities/booking-arrival-token.entity';
import { PartnerCompletionProof } from './entities/partner-completion-proof.entity';
import { BookingService } from './booking.service';
import { BookingController } from './booking.controller';
import { PartnerBookingsController } from './partner-bookings.controller';
import { RecurringPlansController } from './recurring-plans.controller';
import {
  RECURRING_PLAN_SCHEDULER_QUEUE,
  RecurringPlanSchedulerJob,
} from './recurring-plan-scheduler.job';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Booking,
      BookingAssignment,
      BookingStatusEvent,
      WorkSession,
      TimeAdjustment,
      RecurringBookingPlan,
      BookingArrivalToken,
      PartnerCompletionProof,
    ]),
    BullModule.registerQueue({ name: RECURRING_PLAN_SCHEDULER_QUEUE }),
    AuthModule,
    CatalogModule,
    PartnerModule,
    AvailabilityModule,
    forwardRef(() => FinanceModule),
  ],
  controllers: [BookingController, PartnerBookingsController, RecurringPlansController],
  providers: [BookingService, RecurringPlanSchedulerJob],
  exports: [BookingService, TypeOrmModule],
})
export class BookingModule {}
