import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { BOOKING_TRANSITIONS } from '@localcrew/shared-constants';
import { BookingState } from '@localcrew/shared-types';
import { BookingService } from '../src/booking/booking.service';
import { BookingController } from '../src/booking/booking.controller';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { FinanceService } from '../src/finance/finance.service';

const ALL_BOOKING_STATES: BookingState[] = [
  'REQUESTED',
  'AWAITING_PARTNER',
  'PARTNER_ACCEPTED',
  'CONFIRMED',
  'ASSIGNED',
  'EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
  'SERVICE_MARKED_COMPLETE',
  'CUSTOMER_CONFIRMED',
  'DISPUTED',
  'REFUND_PENDING',
  'CLOSED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_PARTNER',
  'NO_SHOW',
  'REFUNDED',
  'ADMIN_CLOSED',
];

describe('BookingService & BookingController (Task 25 & 25.1)', () => {
  let bookingsStore: Map<string, any>;
  let statusEventsStore: any[];
  let completionProofsStore: any[];
  let mockBookingRepo: any;
  let mockStatusEventRepo: any;
  let mockPartnerRepo: any;
  let mockCompletionProofRepo: any;
  let mockDataSource: any;
  let mockCatalogService: any;
  let mockEventEmitter: { emit: ReturnType<typeof vi.fn> };
  let bookingService: BookingService;

  const customerId = '11111111-1111-4111-8111-111111111111';
  const partnerUserId = '22222222-2222-4222-8222-222222222222';
  const partnerId = '33333333-3333-4333-8333-333333333333';
  const electricalCategoryId = '44444444-4444-4444-8444-444444444444';
  const driversCategoryId = '55555555-5555-4555-8555-555555555555';

  beforeEach(() => {
    bookingsStore = new Map();
    statusEventsStore = [];
    completionProofsStore = [];
    let idSeq = 1;

    mockBookingRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (entity: any) => {
        if (!entity.id) {
          entity.id = `00000000-0000-4000-9000-${String(idSeq++).padStart(12, '0')}`;
          entity.createdAt = new Date();
        }
        entity.updatedAt = new Date();
        bookingsStore.set(entity.id, { ...entity });
        return { ...entity };
      }),
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const found = bookingsStore.get(where.id);
          if (!found) return null;
          const catSlug =
            found.categoryId === driversCategoryId ? 'car_drivers' : 'electrical';
          return {
            ...found,
            category: { id: found.categoryId, slug: catSlug },
            statusEvents: statusEventsStore.filter((e) => e.bookingId === found.id),
          };
        }
        if (where.idempotencyKey) {
          for (const b of bookingsStore.values()) {
            if (b.idempotencyKey === where.idempotencyKey) {
              return { ...b };
            }
          }
        }
        return null;
      }),
    };

    mockStatusEventRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (event: any) => {
        const saved = {
          id: `bse-${statusEventsStore.length + 1}`,
          createdAt: new Date(),
          ...event,
        };
        statusEventsStore.push(saved);
        return saved;
      }),
    };

    mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.userId === partnerUserId) {
          return { id: partnerId, userId: partnerUserId };
        }
        return null;
      }),
    };

    mockCompletionProofRepo = {
      count: vi.fn(async ({ where }: any) =>
        completionProofsStore.filter((p) => p.bookingId === where.bookingId).length,
      ),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        const saved = {
          id: `proof-${completionProofsStore.length + 1}`,
          uploadedAt: new Date(),
          ...entity,
        };
        completionProofsStore.push(saved);
        return saved;
      }),
    };

    mockDataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: (entity: any) => {
            if (entity === Booking) return mockBookingRepo;
            if (entity === BookingStatusEvent) return mockStatusEventRepo;
            if (entity?.name === 'PartnerCompletionProof') return mockCompletionProofRepo;
            throw new Error(`Unexpected repository: ${entity?.name}`);
          },
        };
        return cb(manager);
      }),
    };

    mockCatalogService = {
      getCategory: vi.fn(async (idOrSlug: string) => {
        if (idOrSlug === 'car_drivers' || idOrSlug === driversCategoryId) {
          return { id: driversCategoryId, slug: 'car_drivers' };
        }
        return { id: electricalCategoryId, slug: 'electrical' };
      }),
      getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
    };

    mockEventEmitter = { emit: vi.fn() };

    bookingService = new BookingService(
      mockBookingRepo,
      mockPartnerRepo,
      { findOne: vi.fn(), create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      mockCompletionProofRepo,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn(), createQueryBuilder: vi.fn() } as any,
      mockDataSource,
      mockCatalogService,
      mockEventEmitter as any,
      {
        reserveResources: vi.fn().mockResolvedValue([]),
        releaseReservationsByIds: vi.fn().mockResolvedValue(0),
      } as any,
    );
  });

  it('creates a booking with frozen snapshots and idempotency', async () => {
    const key = 'aaaaaaaa-1111-4111-8111-111111111111';
    const payload = {
      partnerId,
      categoryId: 'electrical',
      agreedRatePaise: 149900,
      agreedTerms: { cancellationWindowMinutes: 60 },
      customerSnapshot: { name: '[DEMO] Customer', maskedPhone: '+91******0001' },
      partnerSnapshot: { displayName: '[DEMO] Spark Electricals' },
    };

    const created = await bookingService.createBooking(customerId, payload, key);
    expect(created.status).toBe('REQUESTED');
    expect(created.agreedRatePaise).toBe('149900');
    expect(created.catalogVersion).toBe(1);
    expect(statusEventsStore).toHaveLength(1);
    expect(statusEventsStore[0]).toMatchObject({
      bookingId: created.id,
      fromState: null,
      toState: 'REQUESTED',
    });

    // Idempotent replay
    const replay = await bookingService.createBooking(customerId, payload, key);
    expect(replay.id).toBe(created.id);
    expect(bookingsStore.size).toBe(1);
    expect(mockEventEmitter.emit).not.toHaveBeenCalled();

    // Different payload with same key -> 409 DUPLICATE_REQUEST
    await expect(
      bookingService.createBooking(
        customerId,
        { ...payload, agreedRatePaise: 199900 },
        key,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces access control on getBooking', async () => {
    const created = await bookingService.createBooking(customerId, {
      partnerId,
      categoryId: 'electrical',
      agreedRatePaise: 50000,
      agreedTerms: {},
      customerSnapshot: {},
      partnerSnapshot: {},
    });

    const asCustomer = await bookingService.getBooking(created.id, {
      userId: customerId,
      role: 'customer',
    });
    expect(asCustomer.id).toBe(created.id);

    const asPartner = await bookingService.getBooking(created.id, {
      userId: partnerUserId,
      role: 'partner',
    });
    expect(asPartner.id).toBe(created.id);

    await expect(
      bookingService.getBooking(created.id, {
        userId: '99999999-9999-4999-8999-999999999999',
        role: 'customer',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('exposes POST /v1/bookings, GET /v1/bookings/:id, and POST /v1/bookings/:id/transitions', async () => {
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
      .useValue({
        canActivate: (ctx: any) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = {
            userId: customerId,
            phone: '+919999900001',
            role: 'customer',
            sessionId: 'sess-1',
            mfaVerified: false,
          };
          return true;
        },
      })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    const createRes = await request(app.getHttpServer())
      .post('/v1/bookings')
      .send({
        partnerId,
        categoryId: 'electrical',
        agreedRatePaise: 99900,
        agreedTerms: { warrantyDays: 7 },
        customerSnapshot: { name: '[DEMO] User' },
        partnerSnapshot: { displayName: '[DEMO] Partner' },
      })
      .expect(201);

    const bookingId = createRes.body.id;

    const getRes = await request(app.getHttpServer())
      .get(`/v1/bookings/${bookingId}`)
      .expect(200);
    expect(getRes.body.id).toBe(bookingId);

    const transRes = await request(app.getHttpServer())
      .post(`/v1/bookings/${bookingId}/transitions`)
      .send({ toState: 'AWAITING_PARTNER', reason: 'Dispatched' })
      .expect(201);
    expect(transRes.body.status).toBe('AWAITING_PARTNER');

    await app.close();
  });

  describe('Property 2: Booking state machine validity (Task 25.1)', () => {
    function mulberry32(seed: number) {
      let a = seed;
      return () => {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    it('rejects EN_ROUTE for home-service categories and rejects SERVICE_MARKED_COMPLETE without completion proof', async () => {
      // Home-service (electrical): ASSIGNED -> EN_ROUTE must be rejected
      const homeBooking = await bookingService.createBooking(customerId, {
        partnerId,
        categoryId: 'electrical',
        agreedRatePaise: 50000,
        agreedTerms: {},
        customerSnapshot: {},
        partnerSnapshot: {},
      });
      for (const s of ['AWAITING_PARTNER', 'PARTNER_ACCEPTED', 'CONFIRMED', 'ASSIGNED'] as BookingState[]) {
        await bookingService.transitionBooking(homeBooking.id, { toState: s }, {
          actorId: partnerUserId,
          actorType: 'partner',
          source: 'partner',
        });
      }

      await expect(
        bookingService.transitionBooking(homeBooking.id, { toState: 'EN_ROUTE' }, {
          actorId: partnerUserId,
          actorType: 'partner',
          source: 'partner',
        }),
      ).rejects.toThrow(ConflictException);

      // Advance to IN_PROGRESS directly (legal for home-service)
      await bookingService.transitionBooking(homeBooking.id, { toState: 'IN_PROGRESS' }, {
        actorId: partnerUserId,
        actorType: 'partner',
        source: 'partner',
      });

      // SERVICE_MARKED_COMPLETE without partner_completion_proofs row must be rejected
      await expect(
        bookingService.transitionBooking(
          homeBooking.id,
          { toState: 'SERVICE_MARKED_COMPLETE' },
          { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
        ),
      ).rejects.toThrow(ConflictException);

      // With a partner_completion_proofs row it succeeds
      completionProofsStore.push({
        id: 'proof-seed-1',
        bookingId: homeBooking.id,
        partnerId,
        imageUrl: 'https://cdn.example.com/proof-1.jpg',
        storageKey: 'private/proof-1.jpg',
      });
      const completed = await bookingService.transitionBooking(
        homeBooking.id,
        { toState: 'SERVICE_MARKED_COMPLETE' },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
      );
      expect(completed.status).toBe('SERVICE_MARKED_COMPLETE');

      // Mobility category (car_drivers): ASSIGNED -> EN_ROUTE is allowed
      const driverBooking = await bookingService.createBooking(customerId, {
        partnerId,
        categoryId: 'car_drivers',
        agreedRatePaise: 80000,
        agreedTerms: {},
        customerSnapshot: {},
        partnerSnapshot: {},
      });
      for (const s of ['AWAITING_PARTNER', 'PARTNER_ACCEPTED', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE'] as BookingState[]) {
        const updated = await bookingService.transitionBooking(
          driverBooking.id,
          { toState: s },
          { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
        );
        expect(updated.status).toBe(s);
      }
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'booking.status_changed',
        expect.objectContaining({
          bookingId: driverBooking.id,
          customerId,
          partnerId,
          fromState: 'ASSIGNED',
          toState: 'EN_ROUTE',
        }),
      );
    });

    it('writes exactly one booking_status_event per legal transition across random transition sequences', async () => {
      const rand = mulberry32(25012026);

      for (let trial = 0; trial < 40; trial++) {
        bookingsStore.clear();
        statusEventsStore = [];
        completionProofsStore = [];

        const isHomeService = trial % 2 === 0;
        const booking = await bookingService.createBooking(customerId, {
          partnerId,
          categoryId: isHomeService ? 'electrical' : 'car_drivers',
          agreedRatePaise: 75000,
          agreedTerms: {},
          customerSnapshot: {},
          partnerSnapshot: {},
        });

        let currentState: BookingState = 'REQUESTED';
        let expectedEventCount = 1;

        for (let step = 0; step < 20; step++) {
          const target = ALL_BOOKING_STATES[Math.floor(rand() * ALL_BOOKING_STATES.length)]!;
          const provideProof = rand() > 0.4;
          const isStructurallyLegal = BOOKING_TRANSITIONS[currentState].includes(target);
          const blockedByHomeService = isHomeService && target === 'EN_ROUTE';
          const blockedByMissingProof = target === 'SERVICE_MARKED_COMPLETE' && !provideProof;
          // Req 18.8: ARRIVED is only reachable via arrival-verify, not plain transitions
          const blockedByArrivalGate = target === 'ARRIVED';

          const shouldSucceed =
            isStructurallyLegal &&
            !blockedByHomeService &&
            !blockedByMissingProof &&
            !blockedByArrivalGate;

          if (shouldSucceed) {
            if (target === 'SERVICE_MARKED_COMPLETE' && provideProof) {
              completionProofsStore.push({
                id: `proof-${trial}-${step}`,
                bookingId: booking.id,
                partnerId,
                imageUrl: 'https://cdn.example.com/proof.jpg',
                storageKey: 'private/proof.jpg',
              });
            }
            const updated = await bookingService.transitionBooking(
              booking.id,
              { toState: target },
              { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
            );
            expectedEventCount += 1;
            expect(updated.status).toBe(target);
            expect(statusEventsStore).toHaveLength(expectedEventCount);
            const lastEvent = statusEventsStore[statusEventsStore.length - 1];
            expect(lastEvent.fromState).toBe(currentState);
            expect(lastEvent.toState).toBe(target);
            currentState = target;
          } else {
            await expect(
              bookingService.transitionBooking(
                booking.id,
                { toState: target },
                { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
              ),
            ).rejects.toThrow(ConflictException);
            expect(bookingsStore.get(booking.id).status).toBe(currentState);
            expect(statusEventsStore).toHaveLength(expectedEventCount);
          }
        }
      }
    });
  });
});
