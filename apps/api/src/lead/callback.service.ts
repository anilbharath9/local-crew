import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Partner } from '../partner/entities/partner.entity';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { isHospitalInformationalCategory } from '../catalog/contact-first';
import { CatalogService } from '../catalog/catalog.service';
import { CallbackRequest } from './entities/callback-request.entity';
import { Lead } from './entities/lead.entity';
import { assertCallbackTransition, CallbackState } from './callback.transitions';
import { CreateCallbackDto, PartnerCallbackActionDto } from './dto/callback.dto';
import {
  CONTACT_CONFIRMATION_NUDGE_QUEUE,
  scheduleContactConfirmationNudges,
} from './contact-confirmation-nudge.job';

const ACTION_TO_STATUS: Record<PartnerCallbackActionDto['action'], CallbackState> = {
  acknowledge: 'ACKNOWLEDGED',
  attempt: 'ATTEMPTED',
  reached: 'REACHED',
  unreachable: 'UNREACHABLE',
  close: 'CLOSED',
};

@Injectable()
export class CallbackService {
  constructor(
    @InjectRepository(CallbackRequest)
    private readonly callbackRepository: Repository<CallbackRequest>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(ServiceListing)
    private readonly listingRepository: Repository<ServiceListing>,
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    private readonly catalogService: CatalogService,
    @InjectQueue(CONTACT_CONFIRMATION_NUDGE_QUEUE)
    private readonly nudgeQueue: Queue,
  ) {}

  /**
   * Create CALLBACK_REQUESTED + pending-confirmation LEAD (Req 9.1, 6.5).
   * Does not auto-complete a lead from callback alone (Req 9.3).
   */
  async createCallback(customerId: string, dto: CreateCallbackDto) {
    const partner = await this.partnerRepository.findOne({ where: { id: dto.partnerId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner not found',
        correlationId: crypto.randomUUID(),
      });
    }

    const listing = dto.listingId
      ? await this.listingRepository.findOne({
          where: { id: dto.listingId, partnerId: dto.partnerId, isPublished: true },
          relations: { category: true },
        })
      : await this.listingRepository.findOne({
          where: { partnerId: dto.partnerId, isPublished: true },
          relations: { category: true },
          order: { updatedAt: 'DESC' },
        });

    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Published listing not found for partner',
        correlationId: crypto.randomUUID(),
      });
    }

    if (isHospitalInformationalCategory(listing.category?.slug)) {
      throw new BadRequestException({
        code: 'HOSPITAL_INFO_ONLY',
        message: 'Hospital listings do not use contact-first callback cases',
        correlationId: crypto.randomUUID(),
      });
    }

    const policy = await this.catalogService.getCategoryPolicyVersion(listing.categoryId);
    const lead = await this.leadRepository.save(
      this.leadRepository.create({
        customerId,
        categoryId: listing.categoryId,
        listingId: listing.id,
        status: 'SUBMITTED',
        answers: {
          contact_channel: 'callback',
          pending_confirmation: true,
          note: dto.note ?? 'Callback requested — awaiting in-app confirmation',
          last_callback_at: new Date().toISOString(),
        },
        attachments: [],
        catalogVersion: policy.version,
        correlationId: crypto.randomUUID(),
        submittedAt: new Date(),
      }),
    );

    const callback = await this.callbackRepository.save(
      this.callbackRepository.create({
        customerId,
        partnerId: dto.partnerId,
        leadId: lead.id,
        status: 'CALLBACK_REQUESTED',
      }),
    );

    await scheduleContactConfirmationNudges(this.nudgeQueue, {
      leadId: lead.id,
      customerId,
      partnerId: dto.partnerId,
      source: 'callback',
    });

    return {
      callback,
      contactCase: {
        leadId: lead.id,
        status: lead.status,
        pendingConfirmation: true as const,
      },
    };
  }

  async partnerAction(
    partnerUserId: string,
    callbackId: string,
    dto: PartnerCallbackActionDto,
  ): Promise<CallbackRequest> {
    const partner = await this.partnerRepository.findOne({ where: { userId: partnerUserId } });
    if (!partner) {
      throw new ForbiddenException({
        code: 'PARTNER_REQUIRED',
        message: 'Partner profile required',
        correlationId: crypto.randomUUID(),
      });
    }

    const callback = await this.callbackRepository.findOne({ where: { id: callbackId } });
    if (!callback) {
      throw new NotFoundException({
        code: 'CALLBACK_NOT_FOUND',
        message: 'Callback request not found',
        correlationId: crypto.randomUUID(),
      });
    }
    if (callback.partnerId !== partner.id) {
      throw new ForbiddenException({
        code: 'CALLBACK_FORBIDDEN',
        message: 'Callback is not assigned to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const toState = ACTION_TO_STATUS[dto.action];
    try {
      assertCallbackTransition(callback.status, toState);
    } catch {
      throw new ConflictException({
        code: 'INVALID_CALLBACK_TRANSITION',
        message: `Illegal callback transition from '${callback.status}' to '${toState}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    callback.status = toState;
    callback.partnerReportedOutcome = dto.action;
    return this.callbackRepository.save(callback);
  }

  async getForCustomer(customerId: string, callbackId: string): Promise<CallbackRequest> {
    const callback = await this.callbackRepository.findOne({ where: { id: callbackId } });
    if (!callback || callback.customerId !== customerId) {
      throw new NotFoundException({
        code: 'CALLBACK_NOT_FOUND',
        message: 'Callback request not found',
        correlationId: crypto.randomUUID(),
      });
    }
    return callback;
  }
}
