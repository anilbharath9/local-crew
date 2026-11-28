import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { BookingService } from '../booking/booking.service';
import { Partner } from '../partner/entities/partner.entity';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { User } from '../auth/entities/user.entity';
import { ActivityEvent } from '../common/entities/activity-event.entity';
import { Lead } from './entities/lead.entity';

@Injectable()
export class ContactConfirmationService {
  constructor(
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(ServiceListing)
    private readonly listingRepository: Repository<ServiceListing>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(ActivityEvent)
    private readonly activityEventRepository: Repository<ActivityEvent>,
    private readonly bookingService: BookingService,
  ) {}

  /**
   * Either-party confirm converts pending contact case → BOOKING (Req 36.16).
   * Dial/callback alone never reaches here.
   */
  async confirmContactCase(
    actorUserId: string,
    leadId: string,
    opts?: { note?: string },
  ) {
    const lead = await this.requirePendingContactLead(leadId);
    const listing = lead.listingId
      ? await this.listingRepository.findOne({
          where: { id: lead.listingId },
          relations: { partner: true },
        })
      : null;
    if (!listing) {
      throw new BadRequestException({
        code: 'LISTING_REQUIRED',
        message: 'Contact case has no listing to confirm into a booking',
        correlationId: crypto.randomUUID(),
      });
    }

    await this.assertActorOnCase(actorUserId, lead.customerId, listing.partnerId);

    const customer = await this.userRepository.findOne({ where: { id: lead.customerId } });
    const partner = await this.partnerRepository.findOne({
      where: { id: listing.partnerId },
    });
    if (!customer || !partner) {
      throw new NotFoundException({
        code: 'PARTY_NOT_FOUND',
        message: 'Customer or partner missing for confirmation',
        correlationId: crypto.randomUUID(),
      });
    }

    const fromState = lead.status;
    lead.status = 'CONVERTED_TO_BOOKING';
    lead.answers = {
      ...lead.answers,
      pending_confirmation: false,
      confirmed_at: new Date().toISOString(),
      confirmed_by_user_id: actorUserId,
      confirmation_note: opts?.note ?? null,
      offer_partner_feedback: true,
    };
    await this.leadRepository.save(lead);

    await this.activityEventRepository.save(
      this.activityEventRepository.create({
        entityType: 'lead',
        entityId: lead.id,
        actorId: actorUserId,
        actorType: actorUserId === lead.customerId ? 'customer' : 'partner',
        fromState,
        toState: 'CONVERTED_TO_BOOKING',
        reason: 'contact_confirmation',
        source: 'contact_confirmation',
        correlationId: crypto.randomUUID(),
        metadata: { listingId: listing.id, partnerId: partner.id },
      }),
    );

    const booking = await this.bookingService.createBooking(
      lead.customerId,
      {
        partnerId: partner.id,
        categoryId: lead.categoryId,
        leadId: lead.id,
        agreedRatePaise: 1,
        agreedTerms: {
          source: 'contact_confirmation',
          listingId: listing.id,
          note: 'Created after in-app contact confirmation (not from dial alone)',
        },
        customerSnapshot: {
          userId: customer.id,
          fullName: customer.fullName ?? null,
          phoneMasked: customer.phoneE164
            ? `***${customer.phoneE164.slice(-4)}`
            : null,
        },
        partnerSnapshot: {
          partnerId: partner.id,
          displayName: partner.displayName,
          listingId: listing.id,
        },
      },
      `contact-confirm:${lead.id}`,
    );

    return {
      lead,
      booking,
      offerPartnerFeedback: true,
    };
  }

  async declineContactCase(
    actorUserId: string,
    leadId: string,
    opts?: { note?: string },
  ) {
    const lead = await this.requirePendingContactLead(leadId);
    const listing = lead.listingId
      ? await this.listingRepository.findOne({ where: { id: lead.listingId } })
      : null;
    const partnerId = listing?.partnerId;
    if (partnerId) {
      await this.assertActorOnCase(actorUserId, lead.customerId, partnerId);
    } else if (actorUserId !== lead.customerId) {
      throw new ForbiddenException({
        code: 'CONTACT_CASE_FORBIDDEN',
        message: 'Only the customer or partner may decline this case',
        correlationId: crypto.randomUUID(),
      });
    }

    const fromState = lead.status;
    lead.status = 'CANCELLED';
    lead.answers = {
      ...lead.answers,
      pending_confirmation: false,
      declined_at: new Date().toISOString(),
      declined_by_user_id: actorUserId,
      decline_note: opts?.note ?? null,
    };
    await this.leadRepository.save(lead);

    await this.activityEventRepository.save(
      this.activityEventRepository.create({
        entityType: 'lead',
        entityId: lead.id,
        actorId: actorUserId,
        actorType: actorUserId === lead.customerId ? 'customer' : 'partner',
        fromState,
        toState: 'CANCELLED',
        reason: 'contact_confirmation_declined',
        source: 'contact_confirmation',
        correlationId: crypto.randomUUID(),
      }),
    );

    return { lead };
  }

  private async requirePendingContactLead(leadId: string): Promise<Lead> {
    const lead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundException({
        code: 'CONTACT_CASE_NOT_FOUND',
        message: 'Contact case not found',
        correlationId: crypto.randomUUID(),
      });
    }
    if (lead.answers?.pending_confirmation !== true) {
      throw new BadRequestException({
        code: 'NOT_PENDING_CONFIRMATION',
        message: 'Lead is not a pending-confirmation contact case',
        correlationId: crypto.randomUUID(),
      });
    }
    if (lead.status === 'CONVERTED_TO_BOOKING' || lead.status === 'CANCELLED') {
      throw new BadRequestException({
        code: 'CONTACT_CASE_CLOSED',
        message: 'Contact case is already closed',
        correlationId: crypto.randomUUID(),
      });
    }
    return lead;
  }

  private async assertActorOnCase(
    actorUserId: string,
    customerId: string,
    partnerId: string,
  ): Promise<void> {
    if (actorUserId === customerId) {
      return;
    }
    const partner = await this.partnerRepository.findOne({ where: { id: partnerId } });
    if (partner?.userId === actorUserId) {
      return;
    }
    throw new ForbiddenException({
      code: 'CONTACT_CASE_FORBIDDEN',
      message: 'Only the customer or partner on this case may confirm',
      correlationId: crypto.randomUUID(),
    });
  }
}
