import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { BookingService } from './booking.service';

/** BullMQ queue that materializes due recurring booking plan occurrences (Req 34.3). */
export const RECURRING_PLAN_SCHEDULER_QUEUE = 'recurring-plan-scheduler';

const SCHEDULER_ID = 'recurring-plan-scheduler-daily';
/** Daily tick (24h). */
export const RECURRING_PLAN_SCHEDULER_INTERVAL_MS = 24 * 60 * 60 * 1000;

@Processor(RECURRING_PLAN_SCHEDULER_QUEUE)
@Injectable()
export class RecurringPlanSchedulerJob extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(RecurringPlanSchedulerJob.name);

  constructor(
    private readonly bookingService: BookingService,
    @InjectQueue(RECURRING_PLAN_SCHEDULER_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      { every: RECURRING_PLAN_SCHEDULER_INTERVAL_MS },
      {
        name: 'materialize-due-recurring-plans',
        data: {},
        opts: { removeOnComplete: 30, removeOnFail: 50 },
      },
    );
    this.logger.log(
      `Scheduled recurring plan materialization every ${RECURRING_PLAN_SCHEDULER_INTERVAL_MS}ms`,
    );
  }

  async process(_job: Job): Promise<number> {
    const created = await this.bookingService.processDueRecurringPlans();
    if (created.length > 0) {
      this.logger.log(`Created ${created.length} booking(s) from recurring plans`);
    }
    return created.length;
  }
}
