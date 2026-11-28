import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { CALLBACK_TRANSITIONS } from '@localcrew/shared-constants';
import { CallbackService } from '../src/lead/callback.service';
import { assertCallbackTransition } from '../src/lead/callback.transitions';
import { ContactConfirmationService } from '../src/lead/contact-confirmation.service';
import {
  contactConfirmationNudgeDelaysMinutes,
  scheduleContactConfirmationNudges,
} from '../src/lead/contact-confirmation-nudge.job';
import { STUCK_BOOKING_STARTED_STATES } from '../src/lead/stuck-booking-status.job';

describe('Callback transitions (Task 92.1 / Req 9)', () => {
  it('defines the callback lifecycle states', () => {
    expect(Object.keys(CALLBACK_TRANSITIONS)).toEqual(
      expect.arrayContaining([
        'CALLBACK_REQUESTED',
        'ACKNOWLEDGED',
        'ATTEMPTED',
        'REACHED',
        'UNREACHABLE',
        'CLOSED',
      ]),
    );
    expect(() => assertCallbackTransition('CALLBACK_REQUESTED', 'ACKNOWLEDGED')).not.toThrow();
    expect(() => assertCallbackTransition('CLOSED', 'ATTEMPTED')).toThrow();
  });
});

describe('Contact confirmation nudge scheduling (Task 92.1)', () => {
  it('parses configurable nudge delays', () => {
    const prev = process.env.CONTACT_CONFIRMATION_NUDGE_MINUTES;
    process.env.CONTACT_CONFIRMATION_NUDGE_MINUTES = '15,60';
    expect(contactConfirmationNudgeDelaysMinutes()).toEqual([15, 60]);
    if (prev === undefined) {
      delete process.env.CONTACT_CONFIRMATION_NUDGE_MINUTES;
    } else {
      process.env.CONTACT_CONFIRMATION_NUDGE_MINUTES = prev;
    }
  });

  it('enqueues delayed nudge jobs per lead', async () => {
    const add = vi.fn().mockResolvedValue(undefined);
    await scheduleContactConfirmationNudges({ add } as any, {
      leadId: 'lead-1',
      customerId: 'cust-1',
      partnerId: 'partner-1',
      source: 'callback',
    });
    expect(add.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(add.mock.calls[0][2]).toEqual(
      expect.objectContaining({
        delay: expect.any(Number),
        jobId: expect.stringContaining('contact-nudge:lead-1:'),
      }),
    );
  });

  it('includes started booking states for stuck reminders', () => {
    expect(STUCK_BOOKING_STARTED_STATES).toContain('IN_PROGRESS');
    expect(STUCK_BOOKING_STARTED_STATES).toContain('ARRIVED');
  });
});

describe('CallbackService (Task 92.1)', () => {
  const customerId = '11111111-1111-4111-8111-111111111111';
  const partnerId = '22222222-2222-4222-8222-222222222222';
  const partnerUserId = '33333333-3333-4333-8333-333333333333';
  const listingId = '44444444-4444-4444-8444-444444444444';
  const categoryId = '55555555-5555-4555-8555-555555555555';

  let service: CallbackService;
  let callbackRepository: any;
  let partnerRepository: any;
  let listingRepository: any;
  let leadRepository: any;
  let catalogService: any;
  let nudgeQueue: { add: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    callbackRepository = {
      create: vi.fn((row: any) => row),
      save: vi.fn(async (row: any) => ({
        ...row,
        id: row.id ?? 'cb-1',
        status: row.status ?? 'CALLBACK_REQUESTED',
      })),
      findOne: vi.fn(),
    };
    partnerRepository = {
      findOne: vi.fn().mockResolvedValue({
        id: partnerId,
        userId: partnerUserId,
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
      }),
    };
    leadRepository = {
      create: vi.fn((row: any) => row),
      save: vi.fn(async (row: any) => ({
        ...row,
        id: 'lead-cb-1',
        status: 'SUBMITTED',
      })),
    };
    catalogService = {
      getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
    };
    nudgeQueue = { add: vi.fn().mockResolvedValue(undefined) };

    service = new CallbackService(
      callbackRepository,
      partnerRepository,
      listingRepository,
      leadRepository,
      catalogService,
      nudgeQueue as any,
    );
  });

  it('creates CALLBACK_REQUESTED with pending confirmation lead and schedules nudges', async () => {
    const result = await service.createCallback(customerId, { partnerId, listingId });

    expect(result.callback.status).toBe('CALLBACK_REQUESTED');
    expect(result.contactCase).toEqual({
      leadId: 'lead-cb-1',
      status: 'SUBMITTED',
      pendingConfirmation: true,
    });
    expect(leadRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        answers: expect.objectContaining({
          contact_channel: 'callback',
          pending_confirmation: true,
        }),
      }),
    );
    expect(nudgeQueue.add).toHaveBeenCalled();
  });

  it('rejects hospital callback requests', async () => {
    listingRepository.findOne.mockResolvedValue({
      id: listingId,
      partnerId,
      categoryId,
      isPublished: true,
      category: { id: categoryId, slug: 'hospital' },
    });

    await expect(
      service.createCallback(customerId, { partnerId, listingId }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows partner acknowledge transition and blocks illegal ones', async () => {
    callbackRepository.findOne.mockResolvedValue({
      id: 'cb-1',
      partnerId,
      customerId,
      status: 'CALLBACK_REQUESTED',
    });

    const ack = await service.partnerAction(partnerUserId, 'cb-1', {
      action: 'acknowledge',
    });
    expect(ack.status).toBe('ACKNOWLEDGED');

    callbackRepository.findOne.mockResolvedValue({
      id: 'cb-1',
      partnerId,
      customerId,
      status: 'CLOSED',
    });
    await expect(
      service.partnerAction(partnerUserId, 'cb-1', { action: 'attempt' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('ContactConfirmationService (Task 92.1)', () => {
  const customerId = '11111111-1111-4111-8111-111111111111';
  const partnerId = '22222222-2222-4222-8222-222222222222';
  const partnerUserId = '33333333-3333-4333-8333-333333333333';
  const leadId = '66666666-6666-4666-8666-666666666666';
  const listingId = '44444444-4444-4444-8444-444444444444';
  const categoryId = '55555555-5555-4555-8555-555555555555';

  let service: ContactConfirmationService;
  let leadRepository: any;
  let bookingService: { createBooking: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    leadRepository = {
      findOne: vi.fn().mockResolvedValue({
        id: leadId,
        customerId,
        categoryId,
        listingId,
        status: 'SUBMITTED',
        answers: { pending_confirmation: true, contact_channel: 'direct_call' },
      }),
      save: vi.fn(async (row: any) => row),
    };
    bookingService = {
      createBooking: vi.fn().mockResolvedValue({ id: 'booking-1', status: 'REQUESTED' }),
    };

    service = new ContactConfirmationService(
      leadRepository,
      {
        findOne: vi.fn().mockResolvedValue({
          id: partnerId,
          userId: partnerUserId,
          displayName: '[DEMO] Partner',
        }),
      } as any,
      {
        findOne: vi.fn().mockResolvedValue({
          id: listingId,
          partnerId,
          partner: { id: partnerId },
        }),
      } as any,
      {
        findOne: vi.fn().mockResolvedValue({
          id: customerId,
          fullName: 'Demo Customer',
          phoneE164: '+919999900001',
        }),
      } as any,
      {
        create: vi.fn((row: any) => row),
        save: vi.fn(async (row: any) => row),
      } as any,
      bookingService as any,
    );
  });

  it('confirms pending case into a booking and offers partner feedback', async () => {
    const result = await service.confirmContactCase(customerId, leadId);

    expect(result.booking.id).toBe('booking-1');
    expect(result.offerPartnerFeedback).toBe(true);
    expect(result.lead.status).toBe('CONVERTED_TO_BOOKING');
    expect(result.lead.answers.pending_confirmation).toBe(false);
    expect(bookingService.createBooking).toHaveBeenCalledWith(
      customerId,
      expect.objectContaining({
        partnerId,
        leadId,
        agreedTerms: expect.objectContaining({ source: 'contact_confirmation' }),
      }),
      `contact-confirm:${leadId}`,
    );
  });

  it('declines pending case without creating a booking', async () => {
    const result = await service.declineContactCase(customerId, leadId, {
      note: 'No answer',
    });
    expect(result.lead.status).toBe('CANCELLED');
    expect(bookingService.createBooking).not.toHaveBeenCalled();
  });
});
