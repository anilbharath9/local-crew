import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job, Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { Partner } from '../partner/entities/partner.entity';
import { NotificationService } from '../notification/notification.service';
import type { NotificationRecipient } from '../notification/notification.types';
import { Lead } from './entities/lead.entity';

export const CONTACT_CONFIRMATION_NUDGE_QUEUE = 'contact-confirmation-nudge';

/** Default nudge delays after contact reveal / callback (minutes). Override via env. */
export function contactConfirmationNudgeDelaysMinutes(): number[] {
  const raw = process.env.CONTACT_CONFIRMATION_NUDGE_MINUTES ?? '30,120,1440';
  const parsed = raw
    .split(',')
    .map((v) => parseInt(v.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return parsed.length > 0 ? parsed : [30, 120, 1440];
}

export type ContactConfirmationNudgeJobData = {
  leadId: string;
  customerId: string;
  partnerId: string;
  source: 'direct_call' | 'callback';
  attempt: number;
};

export async function scheduleContactConfirmationNudges(
  queue: Queue,
  input: Omit<ContactConfirmationNudgeJobData, 'attempt'>,
): Promise<void> {
  const delays = contactConfirmationNudgeDelaysMinutes();
  for (let i = 0; i < delays.length; i += 1) {
    const delayMs = delays[i]! * 60_000;
    await queue.add(
      'nudge',
      { ...input, attempt: i + 1 } satisfies ContactConfirmationNudgeJobData,
      {
        delay: delayMs,
        jobId: `contact-nudge:${input.leadId}:${i + 1}`,
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );
  }
}

@Processor(CONTACT_CONFIRMATION_NUDGE_QUEUE)
@Injectable()
export class ContactConfirmationNudgeJob extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(ContactConfirmationNudgeJob.name);

  constructor(
    @InjectRepository(Lead) private readonly leadRepository: Repository<Lead>,
    @InjectRepository(Partner) private readonly partnerRepository: Repository<Partner>,
    private readonly notificationService: NotificationService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    this.logger.log(
      `Contact confirmation nudge delays (min): ${contactConfirmationNudgeDelaysMinutes().join(',')}`,
    );
  }

  async process(job: Job<ContactConfirmationNudgeJobData>): Promise<{ sent: boolean }> {
    const lead = await this.leadRepository.findOne({ where: { id: job.data.leadId } });
    if (!lead) {
      return { sent: false };
    }
    if (lead.status === 'CONVERTED_TO_BOOKING' || lead.status === 'CANCELLED') {
      return { sent: false };
    }
    if (lead.answers?.pending_confirmation !== true) {
      return { sent: false };
    }

    const partner = await this.partnerRepository.findOne({
      where: { id: job.data.partnerId },
    });
    const recipients: NotificationRecipient[] = [{ userId: job.data.customerId }];
    if (partner?.userId) {
      recipients.push({ userId: partner.userId, partnerId: partner.id });
    }

    await this.notificationService.notify({
      eventType: 'contact.confirmation_nudge',
      entityId: `${lead.id}:nudge:${job.data.attempt}`,
      recipients,
      title: 'Confirm your contact',
      body: 'Did you connect? Confirm or decline in the app — dial alone does not confirm a booking.',
      urgency: 'normal',
      data: {
        eventType: 'contact.confirmation_nudge',
        leadId: lead.id,
        source: job.data.source,
        attempt: String(job.data.attempt),
      },
    });

    this.logger.debug(
      `Sent confirmation nudge attempt=${job.data.attempt} lead=${lead.id}`,
    );
    return { sent: true };
  }
}
