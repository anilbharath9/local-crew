import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { SearchModule } from '../search/search.module';
import { Partner } from '../partner/entities/partner.entity';
import { Staff } from './entities/staff.entity';
import { StaffSkill } from './entities/staff-skill.entity';
import { WorkSchedule } from './entities/work-schedule.entity';
import { AvailabilitySnapshot } from './entities/availability-snapshot.entity';
import { ResourceReservation } from './entities/resource-reservation.entity';
import { AvailabilityService } from './availability.service';
import { AvailabilityController } from './availability.controller';
import { ProvidersAvailabilityController } from './providers-availability.controller';
import { PartnerAvailabilityController } from './partner-availability.controller';
import { PartnerTeamController } from './partner-team.controller';
import { PartnerAvailabilityService } from './partner-availability.service';
import { RESERVATION_EXPIRY_QUEUE, ReservationExpiryJob } from './reservation-expiry.job';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Partner,
      Staff,
      StaffSkill,
      WorkSchedule,
      AvailabilitySnapshot,
      ResourceReservation,
    ]),
    BullModule.registerQueue({ name: RESERVATION_EXPIRY_QUEUE }),
    AuthModule,
    SearchModule,
  ],
  controllers: [
    AvailabilityController,
    ProvidersAvailabilityController,
    PartnerAvailabilityController,
    PartnerTeamController,
  ],
  providers: [AvailabilityService, PartnerAvailabilityService, ReservationExpiryJob],
  exports: [TypeOrmModule, AvailabilityService, PartnerAvailabilityService],
})
export class AvailabilityModule {}
