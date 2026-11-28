import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { FinanceService } from '../src/finance/finance.service';
import { PaymentIntent } from '../src/finance/entities/payment-intent.entity';
import { Booking } from '../src/booking/entities/booking.entity';
import { StubPaymentGateway } from '../src/finance/providers/stub-payment-gateway.provider';

const customerId = '11111111-1111-4111-8111-111111111111';
const otherCustomerId = '22222222-2222-4222-8222-222222222222';
const bookingId = '33333333-3333-4333-8333-333333333333';

describe('Payment gateway (Task 52)', () => {
  let intents: PaymentIntent[];
  let bookings: Map<string, Booking>;
  let seq: number;
  let service: FinanceService;
  let gateway: StubPaymentGateway;

  beforeEach(() => {
    intents = [];
    seq = 1;
    bookings = new Map([
      [
        bookingId,
        {
          id: bookingId,
          customerId,
          partnerId: '44444444-4444-4444-8444-444444444444',
          categoryId: '55555555-5555-4555-8555-555555555555',
          status: 'CONFIRMED',
          agreedRatePaise: '149900',
        } as Booking,
      ],
    ]);
    gateway = new StubPaymentGateway();

    const mockIntentRepo = {
      findOne: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.idempotencyKey) {
          return (
            intents.find((i) => i.idempotencyKey === where.idempotencyKey) ?? null
          );
        }
        if (where.gatewayOrderId) {
          return (
            intents.find((i) => i.gatewayOrderId === where.gatewayOrderId) ?? null
          );
        }
        return null;
      }),
      create: vi.fn((data: Partial<PaymentIntent>) => ({ ...data }) as PaymentIntent),
      save: vi.fn(async (entity: PaymentIntent) => {
        const saved = {
          ...entity,
          id: entity.id ?? `pi-${seq++}`,
          createdAt: entity.createdAt ?? new Date(),
        } as PaymentIntent;
        const idx = intents.findIndex((i) => i.id === saved.id);
        if (idx >= 0) intents[idx] = saved;
        else intents.push(saved);
        return { ...saved };
      }),
    };

    service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), save: vi.fn() } as any,
      { verify: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      { find: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      mockIntentRepo as any,
      {
        findOne: vi.fn(async ({ where }: { where: { id: string } }) =>
          bookings.get(where.id) ? { ...bookings.get(where.id)! } : null,
        ),
      } as any,
      gateway,
    );
  });

  it('StubPaymentGateway creates order without real charge and auto-captures', async () => {
    const intent = await service.createPayment(customerId, {
      bookingId,
      amountPaise: 149900,
      idempotencyKey: 'pay-1',
    });

    expect(intent.status).toBe('captured');
    expect(intent.gatewayOrderId).toMatch(/^stub_order_/);
    expect(intent.confirmationLabel).toBe('payment_confirmed_by_gateway');
    expect(intent.paymentMethod).toBe('gateway');
    expect(intent.amountPaise).toBe('149900');
    expect(intents).toHaveLength(1);
  });

  it('createPayment is idempotent on the same key+payload', async () => {
    const first = await service.createPayment(customerId, {
      bookingId,
      amountPaise: 149900,
      idempotencyKey: 'pay-idem',
    });
    const second = await service.createPayment(customerId, {
      bookingId,
      amountPaise: 149900,
      idempotencyKey: 'pay-idem',
    });

    expect(second.id).toBe(first.id);
    expect(intents).toHaveLength(1);
  });

  it('rejects idempotency key reuse with different payload', async () => {
    await service.createPayment(customerId, {
      bookingId,
      amountPaise: 149900,
      idempotencyKey: 'pay-clash',
    });

    bookings.set('99999999-9999-4999-8999-999999999999', {
      id: '99999999-9999-4999-8999-999999999999',
      customerId,
      partnerId: '44444444-4444-4444-8444-444444444444',
      categoryId: '55555555-5555-4555-8555-555555555555',
      status: 'CONFIRMED',
      agreedRatePaise: '10000',
    } as Booking);

    await expect(
      service.createPayment(customerId, {
        bookingId: '99999999-9999-4999-8999-999999999999',
        amountPaise: 10000,
        idempotencyKey: 'pay-clash',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('forbids another customer from creating payment on the booking', async () => {
    await expect(
      service.createPayment(otherCustomerId, {
        bookingId,
        amountPaise: 149900,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects offline payment methods on the gateway assert helper', () => {
    expect(() => service.assertNotOfflinePaymentMethod('cash')).toThrow();
    expect(() => service.assertNotOfflinePaymentMethod('upi_offline')).toThrow();
    expect(() => service.assertNotOfflinePaymentMethod('gateway')).not.toThrow();
  });

  it('webhook is idempotent on gateway_order_id (Req 40.2)', async () => {
    const created = await service.createPayment(customerId, {
      bookingId,
      amountPaise: 50000,
      idempotencyKey: 'pay-wh',
    });

    // Reset to created so webhook can capture once
    created.status = 'created';
    created.confirmationLabel = null;
    intents[0] = { ...created };

    const first = await service.processPaymentWebhook(
      {
        gateway_order_id: created.gatewayOrderId,
        event: 'payment.captured',
      },
      'stub-signature',
    );
    expect(first.duplicate).toBe(false);
    expect(first.intent.status).toBe('captured');
    expect(first.intent.confirmationLabel).toBe('payment_confirmed_by_gateway');

    const second = await service.processPaymentWebhook(
      {
        gateway_order_id: created.gatewayOrderId,
        event: 'payment.captured',
      },
      'stub-signature',
    );
    expect(second.duplicate).toBe(true);
    expect(second.intent.status).toBe('captured');
    expect(intents.filter((i) => i.gatewayOrderId === created.gatewayOrderId)).toHaveLength(
      1,
    );
  });

  it('StubPaymentGateway.verifyWebhookSignature always returns true in Phase 1', () => {
    expect(gateway.verifyWebhookSignature({ a: 1 }, undefined)).toBe(true);
    expect(gateway.verifyWebhookSignature('{}', 'anything')).toBe(true);
  });
});
