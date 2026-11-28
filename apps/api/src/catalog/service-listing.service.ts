import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';
import { ServiceListing } from './entities/service-listing.entity';

/**
 * Domain service for service listings.
 * Publication is gated by approved category enrollment (Req 13.4, 15.4).
 */
@Injectable()
export class ServiceListingService {
  constructor(
    @InjectRepository(ServiceListing)
    private readonly listingRepository: Repository<ServiceListing>,
    @InjectRepository(PartnerServiceEnrollment)
    private readonly enrollmentRepository: Repository<PartnerServiceEnrollment>,
  ) {}

  async getListing(listingId: string): Promise<ServiceListing> {
    const listing = await this.listingRepository.findOne({ where: { id: listingId } });
    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: `Service listing '${listingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    return listing;
  }

  /**
   * Domain-layer publication gate (Req 13.4 / 15.4 / Property 6):
   * `is_published = true` is only allowed when enrollment for
   * `(partner_id, category_id)` has `status = 'approved'`.
   */
  async assertPublishEligible(partnerId: string, categoryId: string): Promise<void> {
    const enrollment = await this.enrollmentRepository.findOne({
      where: { partnerId, categoryId },
    });

    if (!enrollment || enrollment.status !== 'approved') {
      throw new ConflictException({
        code: 'ENROLLMENT_NOT_APPROVED',
        message:
          'Listing cannot be published until partner enrollment for this category is approved',
        correlationId: crypto.randomUUID(),
        details: {
          partnerId,
          categoryId,
          enrollmentStatus: enrollment?.status ?? null,
        },
      });
    }
  }

  async publishListing(listingId: string): Promise<ServiceListing> {
    const listing = await this.getListing(listingId);

    // Enforce in the domain service — not only at the API layer.
    await this.assertPublishEligible(listing.partnerId, listing.categoryId);

    if (listing.isPublished) {
      return listing;
    }

    listing.isPublished = true;
    return this.listingRepository.save(listing);
  }

  async unpublishListing(listingId: string): Promise<ServiceListing> {
    const listing = await this.getListing(listingId);
    if (!listing.isPublished) {
      return listing;
    }
    listing.isPublished = false;
    return this.listingRepository.save(listing);
  }
}
