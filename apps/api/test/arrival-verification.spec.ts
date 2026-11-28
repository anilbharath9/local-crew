import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ARRIVAL_TOKEN_TTL_MS,
  BookingService,
  hashArrivalToken,
} from '../src/booking/booking.service';
import { BookingController } from '../src/booking/booking.controller';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import { BookingArrivalToken } from '../src/booking/entities/booking-arrival-token.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { FinanceService } from '../src/finance/finance.service';

describe('Arrival QR verification (Task 47 / 47.1)', () => {
  const bookingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const partnerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const partnerUserId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const customerId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const T0 = new Date('2026-06-15T10:00:00.000Z');

  let bookings: Map<string, any>;
  let tokens: Map<string, any>;
  let statusEvents: any[];
  let bookingService: BookingService;
  let controller: BookingController;
  let mockEventEmitter: { emit: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    bookings = new Map();
    tokens = new Map();
    statusEvents = [];
    mockEventEmitter = { emit: vi.fn() };

    bookings.set(bookingId, {
      id: bookingId,
      customerId,
      partnerId,
      categoryId: 'cat-drivers',
      status: 'EN_ROUTE',
      agreedRatePaise: '80000',
      agreedTerms: {},
      customerSnapshot: {},
      partnerSnapshot: {},
      catalogVersion: 1,
      completionProofUrls: [],
      correlationId: 'corr-arrival-1',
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

    const mockTokenRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.bookingId) {
          const row = tokens.get(where.bookingId);
          return row ? { ...row } : null;
        }
        return null;
      }),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        if (!entity.id) {
          entity.id = `tok-${tokens.size + 1}`;
        }
        tokens.set(entity.bookingId, { ...entity });
        return { ...entity };
      }),
      createQueryBuilder: vi.fn(() => {
        const state: { bookingId?: string; tokenHash?: string } = {};
        const qb: any = {
          setLock: vi.fn(() => qb),
          where: vi.fn((_sql: string, params: any) => {
            state.bookingId = params.bookingId;
            return qb;
          }),
          andWhere: vi.fn((_sql: string, params: any) => {
            if (params.tokenHash) state.tokenHash = params.tokenHash;
            return qb;
          }),
          getOne: vi.fn(async () => {
            const row = state.bookingId ? tokens.get(state.bookingId) : null;
            if (!row) return null;
            if (state.tokenHash && row.tokenHash !== state.tokenHash) return null;
            return { ...row };
          }),
        };
        return qb;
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
            if (entity === BookingArrivalToken) return mockTokenRepo;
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
      mockTokenRepo as any,
      { count: vi.fn().mockResolvedValue(0), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn(), createQueryBuilder: vi.fn() } as any,
      mockDataSource as any,
      { getCategory: vi.fn(), getCategoryPolicyVersion: vi.fn() } as any,
      mockEventEmitter as any,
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

  it('hashes arrival tokens with SHA-256 hex', () => {
    const token = '11111111-1111-4111-8111-111111111111';
    expect(hashArrivalToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashArrivalToken(token)).toBe(hashArrivalToken(token));
  });

  it('rejects plain transitionBooking to ARRIVED without QR verify (Req 18.8)', async () => {
    await expect(
      bookingService.transitionBooking(
        bookingId,
        { toState: 'ARRIVED' },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ARRIVAL_VERIFICATION_REQUIRED' }),
    });
    expect(bookings.get(bookingId)!.status).toBe('EN_ROUTE');
  });

  describe('integration: arrival token lifecycle (Task 47.1)', () => {
    it('generate → first scan succeeds → second scan of same token is rejected', async () => {
      const qr = await bookingService.generateArrivalQr(bookingId, T0);
      expect(qr.qrToken).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(qr.arrivalCode).toMatch(/^\d{3}$/);
      expect(qr.expiresAt.getTime()).toBe(T0.getTime() + ARRIVAL_TOKEN_TTL_MS);
      expect(tokens.get(bookingId)!.tokenHash).toBe(hashArrivalToken(qr.qrToken));
      expect(tokens.get(bookingId)!.codeHash).toBe(hashArrivalToken(qr.arrivalCode));
      expect(tokens.get(bookingId)!.usedAt).toBeNull();

      const arrived = await bookingService.verifyArrival(
        bookingId,
        { qrToken: qr.qrToken },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
        new Date(T0.getTime() + 60_000),
      );
      expect(arrived.status).toBe('ARRIVED');
      expect(tokens.get(bookingId)!.usedAt).toBeInstanceOf(Date);
      expect(statusEvents).toHaveLength(1);
      expect(statusEvents[0]).toMatchObject({
        fromState: 'EN_ROUTE',
        toState: 'ARRIVED',
        reason: 'arrival_qr_verified',
      });
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'booking.status_changed',
        expect.objectContaining({ toState: 'ARRIVED', bookingId }),
      );

      // Second scan of the same token must be rejected
      bookings.set(bookingId, { ...bookings.get(bookingId)!, status: 'EN_ROUTE' });
      await expect(
        bookingService.verifyArrival(
          bookingId,
          { qrToken: qr.qrToken },
          { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
          new Date(T0.getTime() + 90_000),
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'ARRIVAL_TOKEN_ALREADY_USED' }),
      });
    });

    it('generate → advance past expires_at → scan returns expiry rejection', async () => {
      const qr = await bookingService.generateArrivalQr(bookingId, T0);
      const afterExpiry = new Date(T0.getTime() + ARRIVAL_TOKEN_TTL_MS + 1_000);

      await expect(
        bookingService.verifyArrival(
          bookingId,
          { qrToken: qr.qrToken },
          { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
          afterExpiry,
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'ARRIVAL_TOKEN_EXPIRED' }),
      });
      expect(bookings.get(bookingId)!.status).toBe('EN_ROUTE');
      expect(tokens.get(bookingId)!.usedAt).toBeNull();
    });

    it('accepts shareable 3-digit arrival code (booked-for-someone flow)', async () => {
      const qr = await bookingService.generateArrivalQr(bookingId, T0);

      const arrived = await bookingService.verifyArrival(
        bookingId,
        { method: 'code', arrivalCode: qr.arrivalCode },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
        new Date(T0.getTime() + 30_000),
      );
      expect(arrived.status).toBe('ARRIVED');
      expect(statusEvents[0]).toMatchObject({ reason: 'arrival_code_verified' });
    });

    it('rejects wrong 3-digit arrival code', async () => {
      const qr = await bookingService.generateArrivalQr(bookingId, T0);
      const wrong = qr.arrivalCode === '000' ? '001' : '000';

      await expect(
        bookingService.verifyArrival(
          bookingId,
          { method: 'code', arrivalCode: wrong },
          { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
          new Date(T0.getTime() + 30_000),
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'ARRIVAL_CODE_INVALID' }),
      });
      expect(bookings.get(bookingId)!.status).toBe('EN_ROUTE');
    });

    it('allows manual identity override with reason when challenge is active', async () => {
      await bookingService.generateArrivalQr(bookingId, T0);

      const arrived = await bookingService.verifyArrival(
        bookingId,
        {
          method: 'manual_override',
          confirmedIdentity: true,
          overrideReason: 'Customer booked for relative; verified photo ID on site',
        },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
        new Date(T0.getTime() + 30_000),
      );
      expect(arrived.status).toBe('ARRIVED');
      expect(statusEvents[0].reason).toMatch(/^arrival_manual_override:/);
    });

    it('rejects manual override without confirmedIdentity', async () => {
      await bookingService.generateArrivalQr(bookingId, T0);

      await expect(
        bookingService.verifyArrival(
          bookingId,
          {
            method: 'manual_override',
            confirmedIdentity: false,
            overrideReason: 'face match',
          },
          { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
          new Date(T0.getTime() + 30_000),
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: 'ARRIVAL_IDENTITY_CONFIRMATION_REQUIRED',
        }),
      });
    });
  });

  it('exposes GET arrival-qr and POST arrival-verify via BookingController', async () => {
    const qr = await controller.generateArrivalQr(bookingId);
    expect(qr.qrToken).toBeTruthy();
    expect(qr.arrivalCode).toMatch(/^\d{3}$/);

    const req = {
      user: { userId: partnerUserId, role: 'partner' as const },
    } as any;
    const arrived = await controller.verifyArrival(req, bookingId, {
      qrToken: qr.qrToken,
    });
    expect(arrived.status).toBe('ARRIVED');
  });
});
