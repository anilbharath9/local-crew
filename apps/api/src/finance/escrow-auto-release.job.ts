import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { FinanceService } from './finance.service';

export const ESCROW_AUTO_RELEASE_QUEUE = 'escrow-auto-release';

const SCHEDULER_ID = 'escrow-auto-release-every-60s';
export const ESCROW_AUTO_RELEASE_INTERVAL_MS = 60_000;

/**
 * Periodically releases escrow past the dispute window when no dispute was raised (Req 40.4).
 */
@Processor(ESCROW_AUTO_RELEASE_QUEUE)
@Injectable()
export class EscrowAutoReleaseJob extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(EscrowAutoReleaseJob.name);

  constructor(
    private readonly financeService: FinanceService,
    @InjectQueue(ESCROW_AUTO_RELEASE_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      { every: ESCROW_AUTO_RELEASE_INTERVAL_MS },
      {
        name: 'auto-release-escrow',
        data: {},
        opts: { removeOnComplete: 50, removeOnFail: 50 },
      },
    );
    this.logger.log(
      `Scheduled escrow auto-release every ${ESCROW_AUTO_RELEASE_INTERVAL_MS}ms`,
    );
  }

  async process(_job: Job): Promise<number> {
    const released = await this.financeService.autoReleaseExpiredEscrows();
    if (released > 0) {
      this.logger.log(`Auto-released escrow for ${released} payment intent(s)`);
    }
    return released;
  }
}
