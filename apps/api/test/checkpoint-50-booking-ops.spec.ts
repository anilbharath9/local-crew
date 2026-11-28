import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ErrorCodes } from '@localcrew/shared-types';
import {
  BookingService,
  hashArrivalToken,
} from '../src/booking/booking.service';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import { WorkSession } from '../src/booking/entities/work-session.entity';
import { TimeAdjustment } from '../src/booking/entities/time-adjustment.entity';
import { BookingArrivalToken } from '../src/booking/entities/booking-arrival-token.entity';
import { PartnerCompletionProof } from '../src/booking/entities/partner-completion-proof.entity';
import {
  AvailabilityService,
  intervalsOverlap,
} from '../src/availability/availability.service';
import { ReservationConflictError } from '../src/availability/errors/reservation-conflict.error';
import { ResourceReservation } from '../src/availability/entities/resource-reservation.entity';
import { StaffSkill } from '../src/availability/entities/staff-skill.entity';
import { Staff } from '../src/availability/entities/staff.entity';

const customerId = '11111111-1111-4111-8111-111111111111';
const partnerUserId = '22222222-2222-4222-8222-222222222222';
const partnerId = '33333333-3333-4333-8333-333333333333';
const driversCategoryId = '55555555-5555-4555-8555-555555555555';
const staffId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const T0 = new Date('2026-06-15T10:00:00.000Z');

describe('Checkpoint 50 — Availability and booking operations', () => {
  describe('full booking lifecycle (car driver)', () => {
    let bookings: Map<string, any>;
    let statusEvents: any[];
    let sessions: Map<string, any>;
    let tokens: Map<string, any>;
    let proofs: any[];
    let reservations: ResourceReservation[];
    let bookingService: BookingService;
    let availabilityService: AvailabilityService;
    let mockEventEmitter: { emit: ReturnType<typeof vi.fn> };

    beforeEach(() => {
      bookings = new Map();
      statusEvents = [];
      sessions = new Map();
      tokens = new Map();
      proofs = [];
      reservations = [];
      mockEventEmitter = { emit: vi.fn() };
      let bookingSeq = 1;
      let sessionSeq = 1;
      let resSeq = 1;

      const mockBookingRepo = {
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (entity: any) => {
          if (!entity.id) {
            entity.id = `booking-${bookingSeq++}`;
            entity.createdAt = new Date();
            entity.correlationId = entity.correlationId ?? `corr-${entity.id}`;
          }
          entity.updatedAt = new Date();
          bookings.set(entity.id, { ...entity });
          return { ...entity };
        }),
        findOne: vi.fn(async ({ where, relations }: any) => {
          const found = where.id ? bookings.get(where.id) : null;
          if (!found) {
            if (where.idempotencyKey) {
              for (const b of bookings.values()) {
                if (b.idempotencyKey === where.idempotencyKey) return { ...b };
              }
            }
            return null;
          }
          return {
            ...found,
            category: { id: driversCategoryId, slug: 'car_drivers' },
            statusEvents: relations?.statusEvents
              ? statusEvents.filter((e) => e.bookingId === found.id)
              : undefined,
          };
        }),
      };

      const mockStatusEventRepo = {
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (event: any) => {
          const saved = { id: `bse-${statusEvents.length + 1}`, createdAt: new Date(), ...event };
          statusEvents.push(saved);
          return saved;
        }),
      };

      const isNullOp = (value: unknown): boolean =>
        !!value &&
        typeof value === 'object' &&
        ((value as { _type?: string })._type === 'isNull' ||
          (value as { type?: string }).type === 'isNull');

      const mockSessionRepo = {
        findOne: vi.fn(async ({ where }: any) => {
          const match = [...sessions.values()].find((s) => {
            if (where.id && s.id !== where.id) return false;
            if (where.bookingId && s.bookingId !== where.bookingId) return false;
            if (isNullOp(where.endedAt)) return s.endedAt == null;
            return true;
          });
          return match ? { ...match } : null;
        }),
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (entity: any) => {
          if (!entity.id) {
            entity.id = `ws-${sessionSeq++}`;
            entity.createdAt = new Date();
          }
          sessions.set(entity.id, { ...entity });
          return { ...entity };
        }),
      };

      const mockTokenRepo = {
        findOne: vi.fn(async ({ where }: any) => {
          const row = tokens.get(where.bookingId);
          return row ? { ...row } : null;
        }),
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (entity: any) => {
          if (!entity.id) entity.id = `tok-${tokens.size + 1}`;
          tokens.set(entity.bookingId, { ...entity });
          return { ...entity };
        }),
        createQueryBuilder: vi.fn(() => {
          const state: { bookingId?: string; tokenHash?: string } = {};
          const qb: any = {
            setLock: vi.fn(() => qb),
            where: vi.fn((_s: string, p: any) => {
              state.bookingId = p.bookingId;
              return qb;
            }),
            andWhere: vi.fn((_s: string, p: any) => {
              state.tokenHash = p.tokenHash;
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

      const mockProofRepo = {
        count: vi.fn(async ({ where }: any) =>
          proofs.filter((p) => p.bookingId === where.bookingId).length,
        ),
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (entity: any) => {
          const saved = { id: `proof-${proofs.length + 1}`, uploadedAt: new Date(), ...entity };
          proofs.push(saved);
          return saved;
        }),
      };

      const bookingTxManager = {
        getRepository: (entity: any) => {
          if (entity === Booking) return mockBookingRepo;
          if (entity === BookingStatusEvent) return mockStatusEventRepo;
          if (entity === WorkSession) return mockSessionRepo;
          if (entity === TimeAdjustment) {
            return { create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) };
          }
          if (entity === BookingArrivalToken) return mockTokenRepo;
          if (entity === PartnerCompletionProof) return mockProofRepo;
          throw new Error(`Unexpected booking repo: ${entity?.name}`);
        },
      };

      const mockBookingDataSource = {
        transaction: vi.fn(async (cb: (m: any) => Promise<any>) => cb(bookingTxManager)),
      };

      const staffStore = new Map<string, Staff>([
        [
          staffId,
          {
            id: staffId,
            partnerId,
            fullName: '[DEMO] Driver',
            status: 'active',
          } as Staff,
        ],
      ]);
      const skillsStore: StaffSkill[] = [
        {
          id: 'skill-1',
          staffId,
          categoryId: driversCategoryId,
          skillTags: [],
          permittedVehicleTypes: ['sedan'],
        } as StaffSkill,
      ];

      const reservationRepo = {
        create: vi.fn((data: Partial<ResourceReservation>) => ({ ...data }) as ResourceReservation),
        save: vi.fn(async (entity: ResourceReservation) => {
          const saved = {
            ...entity,
            id: entity.id ?? `res-${String(resSeq++).padStart(4, '0')}`,
            createdAt: entity.createdAt ?? new Date(),
          } as ResourceReservation;
          reservations.push(saved);
          return { ...saved };
        }),
      };
      const skillRepo = {
        find: vi.fn(async ({ where }: { where: { staffId: string } }) =>
          skillsStore.filter((s) => s.staffId === where.staffId).map((s) => ({ ...s })),
        ),
      };

      const availManager = {
        query: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes('FROM staff') && sql.includes('FOR UPDATE')) {
            const ids = params[0] as string[];
            return ids
              .map((id) => staffStore.get(id))
              .filter((s): s is Staff => !!s && s.status === 'active')
              .map((s) => ({ id: s.id }));
          }
          if (sql.includes('FROM resource_reservations') && sql.includes('FOR UPDATE')) {
            const resourceType = params[0] as string;
            const resourceIds = params[1] as string[];
            const statuses = params[2] as string[];
            const startTime = params[3] as Date;
            const endTime = params[4] as Date;
            return reservations
              .filter(
                (r) =>
                  r.resourceType === resourceType &&
                  resourceIds.includes(r.resourceId) &&
                  statuses.includes(r.status) &&
                  intervalsOverlap(r.startTime, r.endTime, startTime, endTime),
              )
              .map((r) => ({
                id: r.id,
                resource_id: r.resourceId,
                category_id: r.categoryId,
                start_time: r.startTime,
                end_time: r.endTime,
                status: r.status,
              }));
          }
          return [];
        }),
        getRepository: (entity: any) => {
          if (entity === ResourceReservation) return reservationRepo;
          if (entity === StaffSkill) return skillRepo;
          throw new Error(`Unexpected avail repo: ${entity?.name}`);
        },
      };

      const mockAvailDataSource = {
        transaction: vi.fn(async (cb: (m: any) => Promise<any>) => cb(availManager)),
        query: vi.fn(),
      };

      availabilityService = new AvailabilityService(
        mockAvailDataSource as any,
        { emit: vi.fn() } as any,
        {} as any,
      );

      bookingService = new BookingService(
        mockBookingRepo as any,
        {
          findOne: vi.fn(async ({ where }: any) =>
            where.userId === partnerUserId || where.id === partnerId
              ? { id: partnerId, userId: partnerUserId, consentAcceptedAt: T0 }
              : null,
          ),
        } as any,
        { findOne: vi.fn(), create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) } as any,
        mockSessionRepo as any,
        { create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) } as any,
        mockTokenRepo as any,
        mockProofRepo as any,
        { findOne: vi.fn(), create: vi.fn(), save: vi.fn(), createQueryBuilder: vi.fn() } as any,
        mockBookingDataSource as any,
        {
          getCategory: vi.fn(async () => ({ id: driversCategoryId, slug: 'car_drivers' })),
          getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
        } as any,
        mockEventEmitter as any,
        availabilityService as any,
      );
    });

    it('create → reserve → EN_ROUTE → QR ARRIVED → work session → proof → CLOSED', async () => {
      const actor = {
        actorId: partnerUserId,
        actorType: 'partner' as const,
        source: 'partner',
      };

      // 1. Create booking
      let booking = await bookingService.createBooking(customerId, {
        partnerId,
        categoryId: 'car_drivers',
        agreedRatePaise: 80000,
        agreedTerms: { vehicle: 'sedan' },
        customerSnapshot: { name: '[DEMO] Customer' },
        partnerSnapshot: { displayName: '[DEMO] Driver Co' },
        scheduledStart: T0.toISOString(),
        scheduledEnd: new Date(T0.getTime() + 2 * 3600_000).toISOString(),
      });
      expect(booking.status).toBe('REQUESTED');

      // 2. Advance to ASSIGNED then EN_ROUTE (car driver)
      for (const state of [
        'AWAITING_PARTNER',
        'PARTNER_ACCEPTED',
        'CONFIRMED',
        'ASSIGNED',
        'EN_ROUTE',
      ] as const) {
        booking = await bookingService.transitionBooking(booking.id, { toState: state }, actor);
        expect(booking.status).toBe(state);
      }

      // 3. Reserve staff for the booking window
      const holds = await availabilityService.reserveResources({
        staffIds: [staffId],
        categoryId: driversCategoryId,
        startTime: T0,
        endTime: new Date(T0.getTime() + 2 * 3600_000),
        bookingId: booking.id,
        status: 'confirmed',
      });
      expect(holds.length).toBeGreaterThan(0);
      expect(reservations.every((r) => r.resourceId === staffId)).toBe(true);

      // 4. QR arrival verification → ARRIVED
      const qr = await bookingService.generateArrivalQr(booking.id, T0);
      expect(hashArrivalToken(qr.qrToken)).toBe(tokens.get(booking.id)!.tokenHash);
      booking = await bookingService.verifyArrival(
        booking.id,
        { qrToken: qr.qrToken },
        actor,
        new Date(T0.getTime() + 60_000),
      );
      expect(booking.status).toBe('ARRIVED');

      // 5. Start work session → IN_PROGRESS
      const session = await bookingService.startWorkSession(
        booking.id,
        { trigger: 'manual' },
        actor,
      );
      expect(session.startTrigger).toBe('manual');
      expect(bookings.get(booking.id)!.status).toBe('IN_PROGRESS');

      // 6. Stop session, upload proof, mark complete
      sessions.set(session.id, {
        ...sessions.get(session.id),
        startedAt: new Date(T0.getTime() - 30 * 60_000),
      });
      const stopped = await bookingService.stopWorkSession(booking.id, session.id, {});
      expect(stopped.durationSeconds).toBeGreaterThan(0);

      await bookingService.addCompletionProof(booking.id, {
        imageUrl: 'https://cdn.example.com/proofs/driver-job.jpg',
        storageKey: 'private/proofs/driver-job.jpg',
      });
      expect(proofs).toHaveLength(1);

      booking = await bookingService.transitionBooking(
        booking.id,
        { toState: 'SERVICE_MARKED_COMPLETE' },
        actor,
      );
      expect(booking.status).toBe('SERVICE_MARKED_COMPLETE');

      // 7. Customer confirm → CLOSED
      booking = await bookingService.transitionBooking(
        booking.id,
        { toState: 'CUSTOMER_CONFIRMED' },
        { actorId: customerId, actorType: 'customer', source: 'customer' },
      );
      booking = await bookingService.transitionBooking(
        booking.id,
        { toState: 'CLOSED' },
        { actorId: customerId, actorType: 'customer', source: 'customer' },
      );
      expect(booking.status).toBe('CLOSED');

      // Status trail includes the key milestones
      const toStates = statusEvents.map((e) => e.toState);
      expect(toStates).toEqual(
        expect.arrayContaining([
          'REQUESTED',
          'EN_ROUTE',
          'ARRIVED',
          'IN_PROGRESS',
          'SERVICE_MARKED_COMPLETE',
          'CUSTOMER_CONFIRMED',
          'CLOSED',
        ]),
      );
    });
  });

  describe('concurrent reservation stress (10 parallel → exactly 1 wins)', () => {
    let reservations: ResourceReservation[];
    let service: AvailabilityService;
    let txGate: Promise<void>;

    beforeEach(() => {
      reservations = [];
      txGate = Promise.resolve();
      let resSeq = 1;

      const staffStore = new Map<string, Staff>([
        [
          staffId,
          {
            id: staffId,
            partnerId,
            fullName: '[DEMO] Contended Driver',
            status: 'active',
          } as Staff,
        ],
      ]);

      const reservationRepo = {
        create: vi.fn((data: Partial<ResourceReservation>) => ({ ...data }) as ResourceReservation),
        save: vi.fn(async (entity: ResourceReservation) => {
          const saved = {
            ...entity,
            id: entity.id ?? `stress-${String(resSeq++).padStart(4, '0')}`,
            createdAt: entity.createdAt ?? new Date(),
          } as ResourceReservation;
          reservations.push(saved);
          return { ...saved };
        }),
      };

      const skillRepo = {
        find: vi.fn(async () => [] as StaffSkill[]),
      };

      const manager = {
        query: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes('FROM staff') && sql.includes('FOR UPDATE')) {
            const ids = params[0] as string[];
            return ids
              .map((id) => staffStore.get(id))
              .filter((s): s is Staff => !!s && s.status === 'active')
              .map((s) => ({ id: s.id }));
          }
          if (sql.includes('FROM resource_reservations') && sql.includes('FOR UPDATE')) {
            const resourceType = params[0] as string;
            const resourceIds = params[1] as string[];
            const statuses = params[2] as string[];
            const startTime = params[3] as Date;
            const endTime = params[4] as Date;
            return reservations
              .filter(
                (r) =>
                  r.resourceType === resourceType &&
                  resourceIds.includes(r.resourceId) &&
                  statuses.includes(r.status) &&
                  intervalsOverlap(r.startTime, r.endTime, startTime, endTime),
              )
              .map((r) => ({
                id: r.id,
                resource_id: r.resourceId,
                category_id: r.categoryId,
                start_time: r.startTime,
                end_time: r.endTime,
                status: r.status,
              }));
          }
          return [];
        }),
        getRepository: (entity: any) => {
          if (entity === ResourceReservation) return reservationRepo;
          if (entity === StaffSkill) return skillRepo;
          throw new Error(`Unexpected repo: ${entity?.name}`);
        },
      };

      // Serialize transactions to simulate SELECT … FOR UPDATE row locking
      const dataSource = {
        transaction: vi.fn(async (cb: (m: any) => Promise<any>) => {
          const prev = txGate;
          let release!: () => void;
          txGate = new Promise<void>((resolve) => {
            release = resolve;
          });
          await prev;
          try {
            return await cb(manager);
          } finally {
            release();
          }
        }),
        query: vi.fn(),
      };

      service = new AvailabilityService(dataSource as any, { emit: vi.fn() } as any, {} as any);
    });

    it('allows exactly one of 10 overlapping parallel reservations to succeed', async () => {
      const start = T0;
      const end = new Date(T0.getTime() + 60 * 60_000);

      const results = await Promise.allSettled(
        Array.from({ length: 10 }, (_, i) =>
          service.reserveResources({
            staffIds: [staffId],
            categoryId: driversCategoryId,
            startTime: start,
            endTime: end,
            bookingId: `booking-stress-${i}`,
            status: 'confirmed',
          }),
        ),
      );

      const successes = results.filter((r) => r.status === 'fulfilled');
      const failures = results.filter((r) => r.status === 'rejected');

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(9);

      for (const failure of failures) {
        expect(failure.status).toBe('rejected');
        if (failure.status === 'rejected') {
          expect(failure.reason).toBeInstanceOf(ReservationConflictError);
          expect(failure.reason.getResponse().code).toBe(ErrorCodes.RESERVATION_CONFLICT);
        }
      }

      const confirmed = reservations.filter(
        (r) => r.resourceId === staffId && r.status === 'confirmed',
      );
      expect(confirmed).toHaveLength(1);
    });
  });
});
