import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ContactViewService } from '../src/lead/contact-view.service';
import {
  classifyContactDisclosureEvent,
  contactViewCountsAsConversion,
  isConversionFunnelEvent,
} from '../src/lead/contact-view.analytics';

describe('ContactView analytics (Task 92 / Req 6.2)', () => {
  it('never treats CONTACT_VIEW as a completed conversion metric', () => {
    expect(contactViewCountsAsConversion()).toBe(false);
    expect(classifyContactDisclosureEvent()).toBe('contact_view');
    expect(isConversionFunnelEvent('contact_view')).toBe(false);
    expect(isConversionFunnelEvent('callback_requested')).toBe(false);
    expect(isConversionFunnelEvent('lead_converted_to_booking')).toBe(true);
    expect(isConversionFunnelEvent('booking_closed')).toBe(true);
  });
});

describe('ContactViewService (Task 92)', () => {
  const customerId = '11111111-1111-4111-8111-111111111111';
  const partnerId = '22222222-2222-4222-8222-222222222222';
  const listingId = '33333333-3333-4333-8333-333333333333';
  const categoryId = '44444444-4444-4444-8444-444444444444';
  const businessPhone = '+919999900050';

  let contactViewRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let partnerRepository: { findOne: ReturnType<typeof vi.fn> };
  let listingRepository: { findOne: ReturnType<typeof vi.fn> };
  let leadRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let catalogService: { getCategoryPolicyVersion: ReturnType<typeof vi.fn> };
  let service: ContactViewService;
  let qb: {
    where: ReturnType<typeof vi.fn>;
    andWhere: ReturnType<typeof vi.fn>;
    orderBy: ReturnType<typeof vi.fn>;
    getOne: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    contactViewRepository = {
      create: vi.fn((row) => row),
      save: vi.fn(async (row) => ({
        ...row,
        id: 'view-1',
        viewedAt: new Date('2026-11-27T12:00:00.000Z'),
      })),
    };
    partnerRepository = {
      findOne: vi.fn().mockResolvedValue({
        id: partnerId,
        userId: 'partner-user',
        displayName: '[DEMO] Partner',
      }),
    };
    listingRepository = {
      findOne: vi.fn().mockResolvedValue({
        id: listingId,
        partnerId,
        categoryId,
        isPublished: true,
        category: { id: categoryId, slug: 'ambulance' },
        extraProfile: { businessPhoneE164: businessPhone },
        description: null,
      }),
    };
    qb = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    };
    leadRepository = {
      create: vi.fn((row) => row),
      save: vi.fn(async (row) => ({
        ...row,
        id: row.id ?? 'lead-contact-1',
        status: row.status ?? 'SUBMITTED',
      })),
      createQueryBuilder: vi.fn(() => qb),
    };
    catalogService = {
      getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
    };

    service = new ContactViewService(
      contactViewRepository as any,
      partnerRepository as any,
      listingRepository as any,
      leadRepository as any,
      catalogService as any,
      { add: vi.fn().mockResolvedValue(undefined) } as any,
    );
  });

  it('records contact_views with business number only and opens pending confirmation case', async () => {
    const result = await service.recordContactView(customerId, partnerId, { listingId });

    expect(result.contactNumber).toBe(businessPhone);
    expect(result.contactCase).toEqual({
      leadId: 'lead-contact-1',
      status: 'SUBMITTED',
      pendingConfirmation: true,
    });
    expect(contactViewRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId,
        partnerId,
        contactNumber: businessPhone,
      }),
    );
    expect(leadRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        answers: expect.objectContaining({
          contact_channel: 'direct_call',
          pending_confirmation: true,
        }),
      }),
    );
  });

  it('never falls back to users.phone_e164 when business phone is missing', async () => {
    listingRepository.findOne.mockResolvedValue({
      id: listingId,
      partnerId,
      categoryId,
      isPublished: true,
      category: { id: categoryId, slug: 'car_drivers' },
      extraProfile: {},
      description: null,
    });

    await expect(
      service.recordContactView(customerId, partnerId, { listingId }),
    ).rejects.toBeInstanceOf(BadRequestException);

    try {
      await service.recordContactView(customerId, partnerId, { listingId });
    } catch (err: any) {
      expect(err.getResponse().code).toBe('CONTACT_UNAVAILABLE');
    }
  });

  it('rejects hospital listings (informational only)', async () => {
    listingRepository.findOne.mockResolvedValue({
      id: listingId,
      partnerId,
      categoryId,
      isPublished: true,
      category: { id: categoryId, slug: 'hospital' },
      extraProfile: { emergencySupportContactE164: '+919999900099' },
      description: null,
    });

    await expect(
      service.recordContactView(customerId, partnerId, { listingId }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'HOSPITAL_INFO_ONLY' }),
    });
  });

  it('updates an existing pending confirmation contact case instead of duplicating', async () => {
    qb.getOne.mockResolvedValue({
      id: 'lead-existing',
      status: 'SUBMITTED',
      listingId: null,
      answers: {
        contact_channel: 'direct_call',
        pending_confirmation: true,
      },
    });

    const result = await service.recordContactView(customerId, partnerId, { listingId });

    expect(result.contactCase.leadId).toBe('lead-existing');
    expect(catalogService.getCategoryPolicyVersion).not.toHaveBeenCalled();
    expect(leadRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'lead-existing',
        listingId,
        answers: expect.objectContaining({
          pending_confirmation: true,
          last_contact_view_at: expect.any(String),
        }),
      }),
    );
  });

  it('returns 404 when partner does not exist', async () => {
    partnerRepository.findOne.mockResolvedValue(null);
    await expect(service.recordContactView(customerId, partnerId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
