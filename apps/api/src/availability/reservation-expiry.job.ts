import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { AvailabilityService } from './availability.service';

/** BullMQ queue that releases expired held reservations (Req 11.2). */
export const RESERVATION_EXPIRY_QUEUE = 'reservation-expiry';

const SCHEDULER_ID = 'reservation-expiry-every-60s';
export const RESERVATION_EXPIRY_INTERVAL_MS = 60_000;

/**
 * Repeats every 60 seconds. Each run releases held reservations past `expires_at`
 * and emits `reservation.expired`.
 */
@Processor(RESERVATION_EXPIRY_QUEUE)
@Injectable()
export class ReservationExpiryJob extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(ReservationExpiryJob.name);

  constructor(
    private readonly availabilityService: AvailabilityService,
    @InjectQueue(RESERVATION_EXPIRY_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      { every: RESERVATION_EXPIRY_INTERVAL_MS },
      {
        name: 'expire-held-reservations',
        data: {},
        opts: { removeOnComplete: 50, removeOnFail: 50 },
      },
    );
    this.logger.log(`Scheduled reservation expiry every ${RESERVATION_EXPIRY_INTERVAL_MS}ms`);
  }

  async process(_job: Job): Promise<number> {
    const released = await this.availabilityService.releaseExpiredReservations();
    if (released.length > 0) {
      this.logger.log(`Released ${released.length} expired held reservation(s)`);
    }
    return released.length;
  }
}
