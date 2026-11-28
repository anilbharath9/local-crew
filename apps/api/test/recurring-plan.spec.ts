import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Job } from 'bullmq';
import {
  advanceOccurrence,
  appendCapacityLedger,
} from '../src/booking/recurring-schedule';
import { BookingService } from '../src/booking/booking.service';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import {
  RECURRING_PLAN_SCHEDULER_INTERVAL_MS,
  RecurringPlanSchedulerJob,
} from '../src/booking/recurring-plan-scheduler.job';

const T0 = new Date('2026-06-15T10:00:00.000Z');
const customerId = '11111111-1111-4111-8111-111111111111';
const partnerId = '22222222-2222-4222-8222-222222222222';
const categoryId = '33333333-3333-4333-8333-333333333333';
const staffId = '44444444-4444-4444-8444-444444444444';

describe('Recurring Booking Plan engine (Task 49)', () => {
  it('advances hourly / weekly / monthly occurrences', () => {
    expect(advanceOccurrence('hourly', T0).toISOString()).toBe('2026-06-15T11:00:00.000Z');
    expect(advanceOccurrence('weekly', T0).toISOString()).toBe('2026-06-22T10:00:00.000Z');
    expect(advanceOccurrence('monthly', T0).toISOString()).toBe('2026-07-15T10:00:00.000Z');
  });

  it('records capacity hold/restore in the schedule ledger', () => {
    const held = appendCapacityLedger({}, 'hold', 'create', T0);
    expect(held.capacityHeld).toBe(true);
    expect(held.capacityLedger?.[0]).toMatchObject({ action: 'hold', reason: 'create' });

    const restored = appendCapacityLedger(held, 'restore', 'pause', T0);
    expect(restored.capacityHeld).toBe(false);
    expect(restored.capacityLedger).toHaveLength(2);
  });

  describe('service + scheduler', () => {
    let plans: Map<string, any>;
    let bookings: Map<string, any>;
    let statusEvents: any[];
    let reservationCalls: any[];
    let releaseCalls: string[][];
    let bookingService: BookingService;
    let mockPlanRepo: any;
    let mockAvailability: any;

    beforeEach(() => {
      plans = new Map();
      bookings = new Map();
      statusEvents = [];
      reservationCalls = [];
      releaseCalls = [];
      let planSeq = 1;
      let bookingSeq = 1;

      const mockBookingRepo = {
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (entity: any) => {
          if (!entity.id) {
            entity.id = `booking-${bookingSeq++}`;
            entity.createdAt = new Date();
          }
          entity.updatedAt = new Date();
          bookings.set(entity.id, { ...entity });
          return { ...entity };
        }),
        findOne: vi.fn(async ({ where }: any) => {
          if (where.id) {
            const found = bookings.get(where.id);
            return found ? { ...found } : null;
          }
          if (where.idempotencyKey) return null;
          return null;
        }),
      };

      const mockStatusEventRepo = {
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (event: any) => {
          const saved = { id: `bse-${statusEvents.length + 1}`, ...event };
          statusEvents.push(saved);
          return saved;
        }),
      };

      mockPlanRepo = {
        create: vi.fn((d: any) => ({ ...d })),
        save: vi.fn(async (entity: any) => {
          if (!entity.id) {
            entity.id = `plan-${planSeq++}`;
            entity.createdAt = new Date();
          }
          plans.set(entity.id, { ...entity });
          return { ...entity };
        }),
        findOne: vi.fn(async ({ where }: any) => {
          const found = plans.get(where.id);
          return found ? { ...found } : null;
        }),
        createQueryBuilder: vi.fn(() => {
          const qb: any = {
            where: vi.fn(() => qb),
            andWhere: vi.fn(() => qb),
            orderBy: vi.fn(() => qb),
            getMany: vi.fn(async () =>
              [...plans.values()].filter(
                (p) =>
                  p.status === 'active' &&
                  p.nextOccurrence &&
                  p.nextOccurrence.getTime() <= T0.getTime(),
              ),
            ),
          };
          return qb;
        }),
      };

      mockAvailability = {
        reserveResources: vi.fn(async (input: any) => {
          reservationCalls.push(input);
          return [{ id: `res-${reservationCalls.length}` }];
        }),
        releaseReservationsByIds: vi.fn(async (ids: string[]) => {
          releaseCalls.push(ids);
          return ids.length;
        }),
      };

      const mockDataSource = {
        transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
          const manager = {
            getRepository: (entity: any) => {
              if (entity === Booking) return mockBookingRepo;
              if (entity === BookingStatusEvent) return mockStatusEventRepo;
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
        { count: vi.fn().mockResolvedValue(0) } as any,
        mockPlanRepo as any,
        mockDataSource as any,
        {
          getCategory: vi.fn().mockResolvedValue({ id: categoryId, slug: 'cleaning' }),
          getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
        } as any,
        { emit: vi.fn() } as any,
        mockAvailability as any,
      );
    });

    it('creates a plan with cadence/schedule and holds capacity when staffIds present', async () => {
      const plan = await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'weekly',
          crewContinuityRequired: true,
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 120,
            agreedRatePaise: 99900,
            staffIds: [staffId],
            customerSnapshot: { name: 'Demo' },
            partnerSnapshot: { displayName: 'CleanCo' },
          },
        },
        T0,
      );

      expect(plan.status).toBe('active');
      expect(plan.cadence).toBe('weekly');
      expect(plan.nextOccurrence?.toISOString()).toBe(T0.toISOString());
      expect(plan.crewContinuityRequired).toBe(true);
      expect(reservationCalls).toHaveLength(1);
      expect(reservationCalls[0].staffIds).toEqual([staffId]);
      expect(plan.schedule.capacityHeld).toBe(true);
      expect(plan.schedule.reservationIds).toEqual(['res-1']);
    });

    it('skip restores capacity, advances next_occurrence, and re-holds', async () => {
      const plan = await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'weekly',
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 60,
            agreedRatePaise: 50000,
            staffIds: [staffId],
          },
        },
        T0,
      );

      const skipped = await bookingService.skipRecurringPlan(plan.id, T0);
      expect(skipped.nextOccurrence?.toISOString()).toBe('2026-06-22T10:00:00.000Z');
      expect(releaseCalls.length).toBeGreaterThanOrEqual(1);
      expect(reservationCalls.length).toBeGreaterThanOrEqual(2);
      expect(skipped.schedule.capacityLedger?.some((e: any) => e.reason === 'skip')).toBe(true);
    });

    it('pause restores capacity and sets status paused', async () => {
      const plan = await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'monthly',
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 60,
            agreedRatePaise: 50000,
            staffIds: [staffId],
          },
        },
        T0,
      );

      const paused = await bookingService.pauseRecurringPlan(plan.id);
      expect(paused.status).toBe('paused');
      expect(paused.schedule.capacityHeld).toBe(false);
      expect(releaseCalls.length).toBeGreaterThanOrEqual(1);
    });

    it('reschedule updates next_occurrence and adjusts capacity', async () => {
      const plan = await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'hourly',
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 30,
            agreedRatePaise: 30000,
            staffIds: [staffId],
          },
        },
        T0,
      );

      const next = '2026-06-15T14:00:00.000Z';
      const rescheduled = await bookingService.rescheduleRecurringPlan(plan.id, {
        nextOccurrence: next,
      });
      expect(rescheduled.nextOccurrence?.toISOString()).toBe(next);
      expect(rescheduled.status).toBe('active');
      expect(rescheduled.schedule.capacityHeld).toBe(true);
    });

    it('daily scheduler materializes due plans into bookings and advances occurrence', async () => {
      const plan = await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'weekly',
          crewContinuityRequired: true,
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 90,
            agreedRatePaise: 75000,
            staffIds: [staffId],
            customerSnapshot: { name: 'Demo' },
            partnerSnapshot: { displayName: 'CleanCo' },
          },
        },
        T0,
      );

      const created = await bookingService.processDueRecurringPlans(T0);
      expect(created).toHaveLength(1);
      expect(created[0].status).toBe('REQUESTED');
      expect(created[0].agreedTerms).toMatchObject({
        recurringPlanId: plan.id,
        crewContinuityRequired: true,
        preferredStaffIds: [staffId],
      });

      const updated = plans.get(plan.id);
      expect(updated.nextOccurrence.toISOString()).toBe('2026-06-22T10:00:00.000Z');
      expect(updated.schedule.capacityHeld).toBe(true);
    });

    it('RecurringPlanSchedulerJob processes due plans on the daily tick', async () => {
      await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'hourly',
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 60,
            agreedRatePaise: 40000,
            customerSnapshot: {},
            partnerSnapshot: {},
          },
        },
        T0,
      );

      const queue = {
        upsertJobScheduler: vi.fn().mockResolvedValue(undefined),
      };
      const job = new RecurringPlanSchedulerJob(bookingService, queue as any);
      await job.onModuleInit();
      expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
        expect.any(String),
        { every: RECURRING_PLAN_SCHEDULER_INTERVAL_MS },
        expect.objectContaining({ name: 'materialize-due-recurring-plans' }),
      );

      const count = await job.process({} as Job);
      expect(count).toBe(1);
      expect(bookings.size).toBe(1);
    });
  });
});
