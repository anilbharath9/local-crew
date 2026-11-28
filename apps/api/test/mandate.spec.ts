import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { BookingService } from '../src/booking/booking.service';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';
import { FinanceService } from '../src/finance/finance.service';
import {
  STUB_MANDATE_ID,
} from '../src/finance/providers/mandate-provider.interface';
import { StubMandateProvider } from '../src/finance/providers/stub-mandate.provider';

const T0 = new Date('2026-06-15T10:00:00.000Z');
const customerId = '11111111-1111-4111-8111-111111111111';
const otherCustomerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const partnerId = '22222222-2222-4222-8222-222222222222';
const categoryId = '33333333-3333-4333-8333-333333333333';

describe('UPI e-Mandate (Task 54)', () => {
  describe('StubMandateProvider', () => {
    it('register returns the fixture mandate_id', async () => {
      const provider = new StubMandateProvider();
      const result = await provider.register({
        customerId,
        planId: 'plan-1',
        partnerId,
        cadence: 'weekly',
        maxAmountPaise: 99900,
      });
      expect(result.mandateId).toBe(STUB_MANDATE_ID);
      expect(result.mandateId).toBe('stub_mandate_fixture_001');
    });

    it('cancel records cancellation without throwing', async () => {
      const provider = new StubMandateProvider();
      await provider.cancel(STUB_MANDATE_ID);
      expect(provider.isCancelled(STUB_MANDATE_ID)).toBe(true);
    });
  });

  describe('RecurringBookingPlan stores mandate_id when payments enabled', () => {
    let plans: Map<string, any>;
    let bookingService: BookingService;
    let mandateProvider: StubMandateProvider;
    let prevFlag: string | undefined;

    beforeEach(() => {
      prevFlag = process.env.IN_APP_PAYMENTS;
      process.env.IN_APP_PAYMENTS = 'true';
      plans = new Map();
      let planSeq = 1;
      mandateProvider = new StubMandateProvider();

      const mockPlanRepo = {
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
      };

      bookingService = new BookingService(
        { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
        { findOne: vi.fn() } as any,
        { findOne: vi.fn(), create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) } as any,
        { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
        { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
        { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
        { count: vi.fn().mockResolvedValue(0) } as any,
        mockPlanRepo as any,
        {
          transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
            const manager = {
              getRepository: (entity: any) => {
                if (entity === Booking) return { findOne: vi.fn(), create: vi.fn(), save: vi.fn() };
                if (entity === BookingStatusEvent) {
                  return { create: vi.fn((d: any) => d), save: vi.fn(async (e: any) => e) };
                }
                throw new Error(`Unexpected repository: ${entity?.name}`);
              },
            };
            return cb(manager);
          }),
        } as any,
        {
          getCategory: vi.fn().mockResolvedValue({ id: categoryId, slug: 'cleaning' }),
          getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
        } as any,
        { emit: vi.fn() } as any,
        {
          reserveResources: vi.fn().mockResolvedValue([]),
          releaseReservationsByIds: vi.fn().mockResolvedValue(0),
        } as any,
        mandateProvider,
      );
    });

    afterEach(() => {
      if (prevFlag === undefined) delete process.env.IN_APP_PAYMENTS;
      else process.env.IN_APP_PAYMENTS = prevFlag;
    });

    it('registers stub mandate and persists mandate_id on the plan', async () => {
      const plan = await bookingService.createRecurringPlan(
        customerId,
        {
          partnerId,
          categoryId: 'cleaning',
          cadence: 'weekly',
          schedule: {
            startAt: T0.toISOString(),
            durationMinutes: 60,
            agreedRatePaise: 99900,
          },
        },
        T0,
      );

      expect(plan.mandateId).toBe(STUB_MANDATE_ID);
      expect(plans.get(plan.id)?.mandateId).toBe(STUB_MANDATE_ID);
    });

    it('does not register a mandate when in-app payments are disabled', async () => {
      process.env.IN_APP_PAYMENTS = 'false';
      const registerSpy = vi.spyOn(mandateProvider, 'register');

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
          },
        },
        T0,
      );

      expect(registerSpy).not.toHaveBeenCalled();
      expect(plan.mandateId ?? null).toBeNull();
    });
  });

  describe('POST /v1/payments/mandate/cancel (FinanceService.cancelMandate)', () => {
    let plans: Map<string, any>;
    let service: FinanceService;
    let mandateProvider: StubMandateProvider;

    beforeEach(() => {
      plans = new Map();
      mandateProvider = new StubMandateProvider();
      let planSeq = 1;

      const mockPlanRepo = {
        findOne: vi.fn(async ({ where }: any) => {
          if (where.id) {
            const found = plans.get(where.id);
            return found ? { ...found } : null;
          }
          return null;
        }),
        find: vi.fn(async ({ where }: any) => {
          return [...plans.values()].filter((p) => {
            if (where.mandateId && p.mandateId !== where.mandateId) return false;
            if (where.customerId && p.customerId !== where.customerId) return false;
            return true;
          });
        }),
        save: vi.fn(async (entity: any) => {
          if (!entity.id) entity.id = `plan-${planSeq++}`;
          plans.set(entity.id, { ...entity });
          return { ...entity };
        }),
        create: vi.fn((d: any) => ({ ...d })),
      };

      service = new FinanceService(
        { find: vi.fn(), save: vi.fn() } as any,
        { findOne: vi.fn(), save: vi.fn() } as any,
        { verify: vi.fn() } as any,
        { findOne: vi.fn() } as any,
        { find: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
        { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
        { findOne: vi.fn() } as any,
        {
          createOrder: vi.fn(),
          verifyWebhookSignature: vi.fn(() => true),
          parseWebhookEvent: vi.fn(),
        } as any,
        mockPlanRepo as any,
        mandateProvider,
      );

      plans.set('plan-1', {
        id: 'plan-1',
        customerId,
        partnerId,
        categoryId,
        cadence: 'weekly',
        schedule: {},
        status: 'active',
        mandateId: STUB_MANDATE_ID,
      });
    });

    it('cancels mandate by mandateId and clears plan.mandate_id', async () => {
      const result = await service.cancelMandate(customerId, {
        mandateId: STUB_MANDATE_ID,
      });

      expect(result.cancelled).toBe(true);
      expect(result.mandateId).toBe(STUB_MANDATE_ID);
      expect(result.planIds).toContain('plan-1');
      expect(plans.get('plan-1')?.mandateId).toBeNull();
      expect(mandateProvider.isCancelled(STUB_MANDATE_ID)).toBe(true);
    });

    it('cancels mandate by planId', async () => {
      const result = await service.cancelMandate(customerId, { planId: 'plan-1' });
      expect(result.cancelled).toBe(true);
      expect(result.mandateId).toBe(STUB_MANDATE_ID);
      expect(plans.get('plan-1')?.mandateId).toBeNull();
    });

    it('rejects cancel when customer does not own the plan', async () => {
      await expect(
        service.cancelMandate(otherCustomerId, { planId: 'plan-1' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects when neither mandateId nor planId provided', async () => {
      await expect(service.cancelMandate(customerId, {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejects unknown mandate for customer', async () => {
      await expect(
        service.cancelMandate(customerId, { mandateId: 'unknown_mandate' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
