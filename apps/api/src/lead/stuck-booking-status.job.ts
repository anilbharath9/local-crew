import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job, Queue } from 'bullmq';
import { In, LessThan, Repository } from 'typeorm';
import { Booking } from '../booking/entities/booking.entity';
import { Partner } from '../partner/entities/partner.entity';
import { ServiceCategory } from '../catalog/entities/service-category.entity';
import { NotificationService } from '../notification/notification.service';
import type { NotificationRecipient } from '../notification/notification.types';

export const STUCK_BOOKING_STATUS_QUEUE = 'stuck-booking-status';

const SCHEDULER_ID = 'stuck-booking-status-every-15m';
export const STUCK_BOOKING_STATUS_INTERVAL_MS = 15 * 60_000;

/** Started states that should close within SLA (Req 36.17). */
export const STUCK_BOOKING_STARTED_STATES = [
  'IN_PROGRESS',
  'ARRIVED',
  'EN_ROUTE',
] as const;

export function stuckBookingSlaHours(): number {
  const raw = parseInt(process.env.STUCK_BOOKING_SLA_HOURS ?? '6', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 6;
}

@Processor(STUCK_BOOKING_STATUS_QUEUE)
@Injectable()
export class StuckBookingStatusReminderJob extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(StuckBookingStatusReminderJob.name);

  constructor(
    @InjectQueue(STUCK_BOOKING_STATUS_QUEUE) private readonly queue: Queue,
    @InjectRepository(Booking) private readonly bookingRepository: Repository<Booking>,
    @InjectRepository(Partner) private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(ServiceCategory)
    private readonly categoryRepository: Repository<ServiceCategory>,
    private readonly notificationService: NotificationService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      { every: STUCK_BOOKING_STATUS_INTERVAL_MS },
      {
        name: 'remind-stuck-bookings',
        data: {},
        opts: { removeOnComplete: 50, removeOnFail: 50 },
      },
    );
    this.logger.log(
      `Scheduled stuck booking reminders every ${STUCK_BOOKING_STATUS_INTERVAL_MS}ms (SLA ${stuckBookingSlaHours()}h)`,
    );
  }

  async process(_job: Job): Promise<number> {
    const cutoff = new Date(Date.now() - stuckBookingSlaHours() * 60 * 60 * 1000);
    const candidates = await this.bookingRepository.find({
      where: {
        status: In([...STUCK_BOOKING_STARTED_STATES]),
        updatedAt: LessThan(cutoff),
      },
      take: 100,
    });

    if (candidates.length === 0) {
      return 0;
    }

    const categories = await this.categoryRepository.find({
      where: { id: In([...new Set(candidates.map((b) => b.categoryId))]) },
    });
    const slugById = new Map(categories.map((c) => [c.id, c.slug]));
    const contactFirstSlugs = new Set(['ambulance', 'car_drivers']);

    let reminded = 0;
    for (const booking of candidates) {
      const slug = slugById.get(booking.categoryId);
      if (!slug || !contactFirstSlugs.has(slug)) {
        continue;
      }

      const partner = await this.partnerRepository.findOne({
        where: { id: booking.partnerId },
      });
      const recipients: NotificationRecipient[] = [{ userId: booking.customerId }];
      if (partner?.userId && partner.userId !== booking.customerId) {
        recipients.push({ userId: partner.userId, partnerId: partner.id });
      }

      await this.notificationService.notify({
        eventType: 'booking.stuck_status_reminder',
        entityId: `${booking.id}:stuck`,
        recipients,
        title: 'Update booking status',
        body: 'This job looks started but not closed. Please update status in the app.',
        urgency: 'urgent',
        data: {
          eventType: 'booking.stuck_status_reminder',
          bookingId: booking.id,
          status: booking.status,
        },
      });
      reminded += 1;
    }

    if (reminded > 0) {
      this.logger.log(`Sent ${reminded} stuck booking status reminder(s)`);
    }
    return reminded;
  }
}
