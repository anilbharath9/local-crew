import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Partner } from '../partner/entities/partner.entity';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { isHospitalInformationalCategory } from '../catalog/contact-first';
import { ContactView } from './entities/contact-view.entity';
import { Lead } from './entities/lead.entity';
import { CatalogService } from '../catalog/catalog.service';
import {
  CONTACT_CONFIRMATION_NUDGE_QUEUE,
  scheduleContactConfirmationNudges,
} from './contact-confirmation-nudge.job';

export type ContactViewResult = {
  partnerId: string;
  listingId: string | null;
  contactNumber: string;
  viewedAt: string;
  /** Soft case — dial alone never confirms a booking. */
  contactCase: {
    leadId: string;
    status: string;
    pendingConfirmation: true;
  };
};

@Injectable()
export class ContactViewService {
  constructor(
    @InjectRepository(ContactView)
    private readonly contactViewRepository: Repository<ContactView>,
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
   * Record a business contact reveal and open/update a pending-confirmation lead.
   * Never exposes users.phone_e164 — only listing/public dispatch numbers (Req 6, 36.14–36.15).
   */
  async recordContactView(
    customerId: string,
    partnerId: string,
    opts?: { listingId?: string },
  ): Promise<ContactViewResult> {
    const partner = await this.partnerRepository.findOne({ where: { id: partnerId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner not found',
        correlationId: crypto.randomUUID(),
      });
    }

    let listing: ServiceListing | null = null;
    if (opts?.listingId) {
      listing = await this.listingRepository.findOne({
        where: { id: opts.listingId, partnerId, isPublished: true },
        relations: { category: true },
      });
      if (!listing) {
        throw new NotFoundException({
          code: 'LISTING_NOT_FOUND',
          message: 'Published listing not found for partner',
          correlationId: crypto.randomUUID(),
        });
      }
    } else {
      listing = await this.listingRepository.findOne({
        where: { partnerId, isPublished: true },
        relations: { category: true },
        order: { updatedAt: 'DESC' },
      });
    }

    const categorySlug = listing?.category?.slug;
    if (isHospitalInformationalCategory(categorySlug)) {
      throw new BadRequestException({
        code: 'HOSPITAL_INFO_ONLY',
        message:
          'Hospital listings are informational only. Use facility support dial or appointment enquiry — contact-first pending confirmation does not apply.',
        correlationId: crypto.randomUUID(),
      });
    }

    const contactNumber = this.resolveBusinessContact(listing, partner);
    if (!contactNumber) {
      throw new BadRequestException({
        code: 'CONTACT_UNAVAILABLE',
        message: 'No business contact number is published for this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const view = await this.contactViewRepository.save(
      this.contactViewRepository.create({
        customerId,
        partnerId,
        contactNumber,
      }),
    );

    const categoryId = listing?.categoryId;
    if (!categoryId) {
      throw new BadRequestException({
        code: 'CATEGORY_REQUIRED',
        message: 'Partner has no published listing category for contact case',
        correlationId: crypto.randomUUID(),
      });
    }

    const lead = await this.openOrUpdatePendingContactCase({
      customerId,
      categoryId,
      listingId: listing?.id ?? null,
    });

    await scheduleContactConfirmationNudges(this.nudgeQueue, {
      leadId: lead.id,
      customerId,
      partnerId,
      source: 'direct_call',
    });

    return {
      partnerId,
      listingId: listing?.id ?? null,
      contactNumber,
      viewedAt: view.viewedAt.toISOString(),
      contactCase: {
        leadId: lead.id,
        status: lead.status,
        pendingConfirmation: true,
      },
    };
  }

  /**
   * Create or refresh a pending-confirmation LEAD for Direct Call (Req 6.5).
   * Dial alone never transitions BOOKING to CONFIRMED.
   */
  private async openOrUpdatePendingContactCase(input: {
    customerId: string;
    categoryId: string;
    listingId: string | null;
  }): Promise<Lead> {
    const existing = await this.leadRepository
      .createQueryBuilder('lead')
      .where('lead.customer_id = :customerId', { customerId: input.customerId })
      .andWhere('lead.category_id = :categoryId', { categoryId: input.categoryId })
      .andWhere('lead.status = :status', { status: 'SUBMITTED' })
      .andWhere(`lead.answers->>'contact_channel' = :channel`, { channel: 'direct_call' })
      .andWhere(`lead.answers->>'pending_confirmation' = 'true'`)
      .orderBy('lead.updated_at', 'DESC')
      .getOne();

    if (existing) {
      existing.listingId = input.listingId ?? existing.listingId ?? null;
      existing.answers = {
        ...existing.answers,
        contact_channel: 'direct_call',
        pending_confirmation: true,
        last_contact_view_at: new Date().toISOString(),
        note: 'Contact reveal — awaiting in-app confirmation; dial alone does not CONFIRMED',
      };
      return this.leadRepository.save(existing);
    }

    const policy = await this.catalogService.getCategoryPolicyVersion(input.categoryId);
    return this.leadRepository.save(
      this.leadRepository.create({
        customerId: input.customerId,
        categoryId: input.categoryId,
        listingId: input.listingId,
        status: 'SUBMITTED',
        answers: {
          contact_channel: 'direct_call',
          pending_confirmation: true,
          last_contact_view_at: new Date().toISOString(),
          note: 'Contact reveal — awaiting in-app confirmation; dial alone does not CONFIRMED',
        },
        attachments: [],
        catalogVersion: policy.version,
        correlationId: crypto.randomUUID(),
        submittedAt: new Date(),
      }),
    );
  }

  private resolveBusinessContact(
    listing: ServiceListing | null,
    partner: Partner,
  ): string | null {
    const profile = (listing?.extraProfile ?? {}) as Record<string, unknown>;
    if (typeof profile.dispatchPhoneE164 === 'string' && profile.dispatchPhoneE164.length > 0) {
      return profile.dispatchPhoneE164;
    }
    if (typeof profile.businessPhoneE164 === 'string' && profile.businessPhoneE164.length > 0) {
      return profile.businessPhoneE164;
    }
    if (
      typeof profile.emergencySupportContactE164 === 'string' &&
      profile.emergencySupportContactE164.length > 0
    ) {
      return profile.emergencySupportContactE164;
    }
    const fromDescription = listing?.description?.match(/\+91\d{10}/)?.[0];
    if (fromDescription) return fromDescription;
    // Never fall back to users.phone_e164 here.
    void partner;
    return null;
  }
}
