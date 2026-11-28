import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  BookingService,
  computeWorkSessionDurationSeconds,
} from '../src/booking/booking.service';
import { BookingController } from '../src/booking/booking.controller';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import { WorkSession } from '../src/booking/entities/work-session.entity';
import { TimeAdjustment } from '../src/booking/entities/time-adjustment.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { FinanceService } from '../src/finance/finance.service';

describe('Work Session timer (Task 46)', () => {
  const bookingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const partnerId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const partnerUserId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const customerId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const adminId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

  let bookings: Map<string, any>;
  let sessions: Map<string, any>;
  let adjustments: any[];
  let statusEvents: any[];
  let partnerConsentAt: Date | null;
  let bookingService: BookingService;
  let controller: BookingController;

  beforeEach(async () => {
    bookings = new Map();
    sessions = new Map();
    adjustments = [];
    statusEvents = [];
    partnerConsentAt = new Date('2026-01-01T00:00:00.000Z');
    let sessionSeq = 1;

    bookings.set(bookingId, {
      id: bookingId,
      customerId,
      partnerId,
      categoryId: 'cat-electrical',
      status: 'ARRIVED',
      agreedRatePaise: '149900',
      agreedTerms: {},
      customerSnapshot: {},
      partnerSnapshot: {},
      catalogVersion: 1,
      completionProofUrls: [],
      correlationId: 'corr-ws-1',
      actualStart: null,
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

    const mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id === partnerId) {
          return {
            id: partnerId,
            userId: partnerUserId,
            consentAcceptedAt: partnerConsentAt,
          };
        }
        return null;
      }),
    };

    const isNullOp = (value: unknown): boolean =>
      !!value &&
      typeof value === 'object' &&
      ((value as { _type?: string; type?: string })._type === 'isNull' ||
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
          entity.id = `ws-${String(sessionSeq++).padStart(4, '0')}`;
          entity.createdAt = new Date();
        }
        sessions.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    const mockAdjustmentRepo = {
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        const saved = {
          id: `adj-${adjustments.length + 1}`,
          createdAt: new Date(),
          ...entity,
        };
        adjustments.push(saved);
        return saved;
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

    const mockDataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: (entity: any) => {
            if (entity === Booking) return mockBookingRepo;
            if (entity === BookingStatusEvent) return mockStatusEventRepo;
            if (entity === WorkSession) return mockSessionRepo;
            if (entity === TimeAdjustment) return mockAdjustmentRepo;
            throw new Error(`Unexpected repository: ${entity?.name}`);
          },
        };
        return cb(manager);
      }),
    };

    bookingService = new BookingService(
      mockBookingRepo as any,
      mockPartnerRepo as any,
      { findOne: vi.fn(), create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) } as any,
      mockSessionRepo as any,
      mockAdjustmentRepo as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { count: vi.fn().mockResolvedValue(0), create: vi.fn(), save: vi.fn() } as any,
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

  it('computes duration_seconds as floor of ended_at - started_at', () => {
    const started = new Date('2026-06-15T10:00:00.000Z');
    const ended = new Date('2026-06-15T10:05:30.400Z');
    expect(computeWorkSessionDurationSeconds(started, ended)).toBe(330);
  });

  it('starts a manual work session and advances ARRIVED → IN_PROGRESS', async () => {
    const session = await bookingService.startWorkSession(
      bookingId,
      { trigger: 'manual' },
      { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
    );

    expect(session.startTrigger).toBe('manual');
    expect(session.endedAt).toBeNull();
    expect(session.durationSeconds).toBeNull();
    expect(bookings.get(bookingId)!.status).toBe('IN_PROGRESS');
    expect(statusEvents).toHaveLength(1);
    expect(statusEvents[0]).toMatchObject({
      fromState: 'ARRIVED',
      toState: 'IN_PROGRESS',
    });
  });

  it('allows auto_consent start when partner previously granted consent', async () => {
    const session = await bookingService.startWorkSession(
      bookingId,
      { trigger: 'auto_consent' },
      { actorId: partnerUserId, actorType: 'partner', source: 'system' },
    );
    expect(session.startTrigger).toBe('auto_consent');
  });

  it('rejects auto_consent start when partner has not granted consent', async () => {
    partnerConsentAt = null;
    await expect(
      bookingService.startWorkSession(
        bookingId,
        { trigger: 'auto_consent' },
        { actorId: partnerUserId, actorType: 'partner', source: 'system' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('stops a session and stores duration_seconds', async () => {
    const started = await bookingService.startWorkSession(
      bookingId,
      { trigger: 'manual' },
      { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
    );

    // Force a known startedAt for deterministic duration
    const knownStart = new Date(Date.now() - 90_000);
    sessions.set(started.id, { ...sessions.get(started.id), startedAt: knownStart });

    const stopped = await bookingService.stopWorkSession(bookingId, started.id, {});
    expect(stopped.endedAt).toBeInstanceOf(Date);
    expect(stopped.durationSeconds).toBeGreaterThanOrEqual(89);
    expect(stopped.durationSeconds).toBeLessThanOrEqual(91);
  });

  it('rejects a second open session on the same booking', async () => {
    await bookingService.startWorkSession(
      bookingId,
      { trigger: 'manual' },
      { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
    );

    await expect(
      bookingService.startWorkSession(
        bookingId,
        { trigger: 'manual' },
        { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('adjusts duration with mandatory reason and preserves original in audit row', async () => {
    const started = await bookingService.startWorkSession(
      bookingId,
      { trigger: 'manual' },
      { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
    );
    sessions.set(started.id, {
      ...sessions.get(started.id),
      startedAt: new Date(Date.now() - 3_600_000),
    });
    const stopped = await bookingService.stopWorkSession(bookingId, started.id, {});

    const result = await bookingService.adjustWorkSessionDuration(
      bookingId,
      stopped.id,
      { newDurationSeconds: 3500, reason: 'Lunch break deducted' },
      adminId,
    );

    expect(result.session.durationSeconds).toBe(3500);
    expect(result.adjustment).toMatchObject({
      oldDurationSeconds: stopped.durationSeconds,
      newDurationSeconds: 3500,
      reason: 'Lunch break deducted',
      adjustedBy: adminId,
    });
    expect(adjustments).toHaveLength(1);
  });

  it('rejects time adjustment without a reason', async () => {
    const started = await bookingService.startWorkSession(
      bookingId,
      { trigger: 'manual' },
      { actorId: partnerUserId, actorType: 'partner', source: 'partner' },
    );
    sessions.set(started.id, {
      ...sessions.get(started.id),
      startedAt: new Date(Date.now() - 60_000),
    });
    await bookingService.stopWorkSession(bookingId, started.id, {});

    await expect(
      bookingService.adjustWorkSessionDuration(
        bookingId,
        started.id,
        { newDurationSeconds: 50, reason: '   ' },
        adminId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exposes start and stop via BookingController', async () => {
    const req = {
      user: { userId: partnerUserId, role: 'partner' as const },
    } as any;

    const started = await controller.startWorkSession(req, bookingId, {
      trigger: 'manual',
    });
    expect(started.startTrigger).toBe('manual');

    sessions.set(started.id, {
      ...sessions.get(started.id),
      startedAt: new Date(Date.now() - 45_000),
    });

    const stopped = await controller.stopWorkSession(bookingId, started.id, {});
    expect(stopped.durationSeconds).toBeGreaterThanOrEqual(44);
  });
});
