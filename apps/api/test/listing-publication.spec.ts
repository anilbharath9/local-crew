import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { ServiceListingService } from '../src/catalog/service-listing.service';
import { ServiceListing } from '../src/catalog/entities/service-listing.entity';
import { PartnerServiceEnrollment } from '../src/partner/entities/partner-service-enrollment.entity';

const ENROLLMENT_STATUSES: PartnerServiceEnrollment['status'][] = [
  'pending',
  'needs_changes',
  'approved',
  'rejected',
  'suspended',
];

describe('ServiceListingService.publishListing (Task 39 / 39.1)', () => {
  const partnerId = '11111111-1111-4111-8111-111111111111';
  const categoryId = '22222222-2222-4222-8222-222222222222';
  const listingId = '33333333-3333-4333-8333-333333333333';
  const enrollmentId = '44444444-4444-4444-8444-444444444444';

  let listingsStore: Map<string, ServiceListing>;
  let enrollmentsStore: Map<string, PartnerServiceEnrollment>;
  let mockListingRepo: any;
  let mockEnrollmentRepo: any;
  let service: ServiceListingService;

  beforeEach(() => {
    listingsStore = new Map([
      [
        listingId,
        {
          id: listingId,
          partnerId,
          categoryId,
          title: '[DEMO] Electrical',
          pricingModel: 'fixed-price',
          isPublished: false,
          offeredContactMethods: ['call', 'callback'],
        } as ServiceListing,
      ],
    ]);

    enrollmentsStore = new Map([
      [
        enrollmentId,
        {
          id: enrollmentId,
          partnerId,
          categoryId,
          status: 'pending',
          enrolledAt: new Date(),
          approvedAt: null,
        } as PartnerServiceEnrollment,
      ],
    ]);

    mockListingRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        const found = listingsStore.get(where.id);
        return found ? { ...found } : null;
      }),
      save: vi.fn(async (entity: ServiceListing) => {
        listingsStore.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    mockEnrollmentRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        const found = [...enrollmentsStore.values()].find(
          (e) => e.partnerId === where.partnerId && e.categoryId === where.categoryId,
        );
        return found ? { ...found } : null;
      }),
    };

    service = new ServiceListingService(mockListingRepo, mockEnrollmentRepo);
  });

  it('rejects publish when enrollment is pending (integration-style domain gate)', async () => {
    try {
      await service.publishListing(listingId);
      expect.unreachable('expected ENROLLMENT_NOT_APPROVED');
    } catch (err: any) {
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getResponse().code).toBe('ENROLLMENT_NOT_APPROVED');
    }
    expect(listingsStore.get(listingId)?.isPublished).toBe(false);
    expect(mockListingRepo.save).not.toHaveBeenCalled();
  });

  it('publishes listing when enrollment is approved', async () => {
    enrollmentsStore.set(enrollmentId, {
      ...enrollmentsStore.get(enrollmentId)!,
      status: 'approved',
      approvedAt: new Date(),
    });

    const published = await service.publishListing(listingId);
    expect(published.isPublished).toBe(true);
    expect(listingsStore.get(listingId)?.isPublished).toBe(true);
  });

  it('rejects publish when no enrollment row exists', async () => {
    enrollmentsStore.clear();
    await expect(service.publishListing(listingId)).rejects.toBeInstanceOf(ConflictException);
    expect(listingsStore.get(listingId)?.isPublished).toBe(false);
  });

  describe('Property 6 (partial): Listing publication requires approved enrollment (Task 39.1)', () => {
    function mulberry32(seed: number) {
      let a = seed;
      return () => {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    it('allows is_published=true only when enrollment status is approved', async () => {
      const rand = mulberry32(39012026);

      for (let trial = 0; trial < 40; trial++) {
        const status =
          ENROLLMENT_STATUSES[Math.floor(rand() * ENROLLMENT_STATUSES.length)]!;

        listingsStore.set(listingId, {
          ...listingsStore.get(listingId)!,
          isPublished: false,
        });
        enrollmentsStore.set(enrollmentId, {
          id: enrollmentId,
          partnerId,
          categoryId,
          status,
          enrolledAt: new Date(),
          approvedAt: status === 'approved' ? new Date() : null,
        } as PartnerServiceEnrollment);

        if (status === 'approved') {
          const published = await service.publishListing(listingId);
          expect(published.isPublished).toBe(true);
        } else {
          try {
            await service.publishListing(listingId);
            expect.unreachable('expected ENROLLMENT_NOT_APPROVED');
          } catch (err: any) {
            expect(err).toBeInstanceOf(ConflictException);
            expect(err.getResponse().code).toBe('ENROLLMENT_NOT_APPROVED');
          }
          expect(listingsStore.get(listingId)?.isPublished).toBe(false);
        }
      }
    });
  });
});
