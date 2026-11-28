import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BookingService } from '../src/booking/booking.service';
import { BookingController } from '../src/booking/booking.controller';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import { PartnerCompletionProof } from '../src/booking/entities/partner-completion-proof.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { FinanceService } from '../src/finance/finance.service';

describe('Completion proof upload gate (Task 48)', () => {
  const bookingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const partnerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const partnerUserId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const customerId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  let bookings: Map<string, any>;
  let proofs: any[];
  let statusEvents: any[];
  let bookingService: BookingService;
  let controller: BookingController;

  beforeEach(async () => {
    bookings = new Map();
    proofs = [];
    statusEvents = [];

    bookings.set(bookingId, {
      id: bookingId,
      customerId,
      partnerId,
      categoryId: 'cat-electrical',
      status: 'IN_PROGRESS',
      agreedRatePaise: '149900',
      agreedTerms: {},
      customerSnapshot: {},
      partnerSnapshot: {},
      catalogVersion: 1,
      completionProofUrls: [],
      correlationId: 'corr-proof-1',
      actualStart: new Date('2026-06-15T10:00:00.000Z'),
      actualEnd: null,
    });

    const mockBookingRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        const found = bookings.get(where.id);
        return found ? { ...found } : null;
      }),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        bookings.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    const mockProofRepo = {
      count: vi.fn(async ({ where }: any) =>
        proofs.filter((p) => p.bookingId === where.bookingId).length,
      ),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        const saved = {
          id: `proof-${proofs.length + 1}`,
          uploadedAt: new Date(),
          ...entity,
        };
        proofs.push(saved);
        return saved;
      }),
    };

    const mockStatusEventRepo = {
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (event: any) => {
        const saved = {
          id: `bse-${statusEvents.length + 1}`,
          createdAt: new Date(),
          ...event,
        };
        statusEvents.push(saved);
        return saved;
      }),
    };

    const mockDataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: (entity: any) => {
            if (entity === Booking) return mockBookingRepo;
            if (entity === BookingStatusEvent) return mockStatusEventRepo;
            if (entity === PartnerCompletionProof) return mockProofRepo;
            throw new Error(`Unexpected repository: ${entity?.name}`);
          },
        };
        return cb(manager);
      }),
    };

    bookingService = new BookingService(
      mockBookingRepo as any,
      { findOne: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      mockProofRepo as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn(), createQueryBuilder: vi.fn() } as any,
      mockDataSource as any,
      { getCategory: vi.fn(), getCategoryPolicyVersion: vi.fn() } as any,
      { emit: vi.fn() } as any,
      {
        reserveResources: vi.fn().mockResolvedValue([]),
        releaseReservationsByIds: vi.fn().mockResolvedValue(0),
      } as any,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [BookingController],
      providers: [
        { provide: BookingService, useValue: bookingService },
        {
          provide: FinanceService,
          useValue: {
            getBookingPaymentStatus: vi.fn(async (id: string) => ({
              bookingId: id,
              paymentStatus: 'unpaid',
              confirmationLabel: null,
              paymentMethod: null,
              displayLabel: 'unpaid',
              amountPaise: null,
              reconciledIndependently: false,
            })),
            recordDeclaredPayment: vi.fn(),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = moduleRef.get(BookingController);
  });

  it('rejects SERVICE_MARKED_COMPLETE when no partner_completion_proofs row exists', async () => {
    await expect(
      bookingService.transitionBooking(
        bookingId,
        { toState: 'SERVICE_MARKED_COMPLETE' },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      bookingService.transitionBooking(
        bookingId,
        { toState: 'SERVICE_MARKED_COMPLETE' },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'COMPLETION_PROOF_REQUIRED' }),
    });
    expect(bookings.get(bookingId)!.status).toBe('IN_PROGRESS');
  });

  it('uploads completion proof then allows SERVICE_MARKED_COMPLETE', async () => {
    const proof = await bookingService.addCompletionProof(bookingId, {
      imageUrl: 'https://cdn.example.com/proofs/job-1.jpg',
      storageKey: 'private/completion-proofs/job-1.jpg',
    });

    expect(proof).toMatchObject({
      bookingId,
      partnerId,
      imageUrl: 'https://cdn.example.com/proofs/job-1.jpg',
      storageKey: 'private/completion-proofs/job-1.jpg',
    });
    expect(proofs).toHaveLength(1);
    expect(bookings.get(bookingId)!.completionProofUrls).toContain(
      'https://cdn.example.com/proofs/job-1.jpg',
    );

    const completed = await bookingService.transitionBooking(
      bookingId,
      { toState: 'SERVICE_MARKED_COMPLETE' },
      { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
    );
    expect(completed.status).toBe('SERVICE_MARKED_COMPLETE');
    expect(completed.actualEnd).toBeInstanceOf(Date);
    expect(statusEvents).toHaveLength(1);
    expect(statusEvents[0]).toMatchObject({
      fromState: 'IN_PROGRESS',
      toState: 'SERVICE_MARKED_COMPLETE',
    });
  });

  it('rejects proof upload when booking is not IN_PROGRESS', async () => {
    bookings.set(bookingId, {
      ...bookings.get(bookingId)!,
      status: 'ASSIGNED',
    });

    await expect(
      bookingService.addCompletionProof(bookingId, {
        imageUrl: 'https://cdn.example.com/x.jpg',
        storageKey: 'private/x.jpg',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'COMPLETION_PROOF_NOT_ALLOWED' }),
    });
  });

  it('exposes POST /v1/bookings/:id/completion-proof via BookingController', async () => {
    const proof = await controller.uploadCompletionProof(bookingId, {
      imageUrl: 'https://cdn.example.com/via-controller.jpg',
      storageKey: 'private/via-controller.jpg',
    });
    expect(proof.imageUrl).toBe('https://cdn.example.com/via-controller.jpg');
    expect(proofs).toHaveLength(1);
  });
});
