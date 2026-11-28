import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  buildInvoiceNumber,
  FinanceService,
} from '../src/finance/finance.service';
import { PaymentIntent } from '../src/finance/entities/payment-intent.entity';
import { LedgerEntry } from '../src/finance/entities/ledger-entry.entity';
import { Booking } from '../src/booking/entities/booking.entity';

const bookingId = '33333333-3333-4333-8333-333333333333';
const partnerId = '44444444-4444-4444-8444-444444444444';
const customerId = '11111111-1111-4111-8111-111111111111';

describe('Invoice data endpoint (Task 56 / Req 20.6, 40.5)', () => {
  let intents: PaymentIntent[];
  let entries: LedgerEntry[];
  let bookings: Map<string, Booking>;
  let service: FinanceService;

  beforeEach(() => {
    intents = [];
    entries = [];
    bookings = new Map([
      [
        bookingId,
        {
          id: bookingId,
          customerId,
          partnerId,
          categoryId: 'plumbing',
          status: 'CUSTOMER_CONFIRMED',
          agreedRatePaise: '149900',
          agreedTerms: { warrantyDays: 7 },
          customerSnapshot: { name: '[DEMO] Customer' },
          partnerSnapshot: { displayName: '[DEMO] Plumber' },
          scheduledStart: new Date('2026-06-15T10:00:00.000Z'),
          scheduledEnd: new Date('2026-06-15T12:00:00.000Z'),
          actualStart: new Date('2026-06-15T10:05:00.000Z'),
          actualEnd: new Date('2026-06-15T11:40:00.000Z'),
          correlationId: 'corr-inv-1',
          createdAt: new Date('2026-06-01T08:00:00.000Z'),
        } as Booking,
      ],
    ]);

    service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      { verify: vi.fn() } as any,
      {
        findOne: vi.fn(),
        create: vi.fn(),
        save: vi.fn(),
      } as any,
      {
        find: vi.fn(async ({ where }: { where: { bookingId?: string } }) =>
          entries
            .filter((e) => !where.bookingId || e.bookingId === where.bookingId)
            .map((e) => ({ ...e })),
        ),
        create: vi.fn(),
        save: vi.fn(),
      } as any,
      {
        find: vi.fn(async ({ where }: { where: { bookingId: string } }) =>
          intents
            .filter((i) => i.bookingId === where.bookingId)
            .map((i) => ({ ...i })),
        ),
        findOne: vi.fn(),
        create: vi.fn(),
        save: vi.fn(),
      } as any,
      {
        findOne: vi.fn(async ({ where }: { where: { id: string } }) =>
          bookings.get(where.id) ? { ...bookings.get(where.id)! } : null,
        ),
      } as any,
      { createOrder: vi.fn() } as any,
    );
  });

  it('buildInvoiceNumber is stable and unique per booking', () => {
    const a = buildInvoiceNumber(bookingId, new Date('2026-06-01T08:00:00.000Z'));
    const b = buildInvoiceNumber(bookingId, new Date('2026-06-01T08:00:00.000Z'));
    expect(a).toBe(b);
    expect(a).toMatch(/^INV-20260601-333333333333$/);
  });

  it('returns structured invoice with job, parties, line items, and unpaid label', async () => {
    const invoice = await service.getBookingInvoice(bookingId);

    expect(invoice.invoiceNumber).toBe(
      buildInvoiceNumber(bookingId, new Date('2026-06-01T08:00:00.000Z')),
    );
    expect(invoice.bookingId).toBe(bookingId);
    expect(invoice.currency).toBe('INR');
    expect(invoice.job.status).toBe('CUSTOMER_CONFIRMED');
    expect(invoice.job.categoryId).toBe('plumbing');
    expect(invoice.job.agreedRatePaise).toBe(149900);
    expect(invoice.customer.id).toBe(customerId);
    expect(invoice.customer.snapshot).toEqual({ name: '[DEMO] Customer' });
    expect(invoice.partner.id).toBe(partnerId);
    expect(invoice.partner.snapshot).toEqual({ displayName: '[DEMO] Plumber' });
    expect(invoice.lineItems).toHaveLength(1);
    expect(invoice.lineItems[0]!.description).toBe('Agreed service charge');
    expect(invoice.totals.totalPaise).toBe(149900);
    expect(invoice.payment.label).toBe('unpaid');
    expect(invoice.payment.reconciledIndependently).toBe(false);
  });

  it('shows declared_paid self-reported wording for cash/offline (not gateway-confirmed)', async () => {
    intents.push({
      id: 'pi-cash',
      bookingId,
      customerId,
      amountPaise: '149900',
      currency: 'INR',
      gateway: 'stub',
      status: 'captured',
      escrowHeld: false,
      paymentMethod: 'cash',
      confirmationLabel: 'declared_paid',
    } as PaymentIntent);

    entries.push({
      id: 'le-1',
      debitAccountId: 'acct-declared',
      creditAccountId: 'acct-earn',
      amountPaise: '149900',
      currency: 'INR',
      entryType: 'job_payment',
      bookingId,
      correlationId: 'corr-inv-1',
      description: 'declared_paid_self_reported; method=cash',
    } as LedgerEntry);

    const invoice = await service.getBookingInvoice(bookingId);

    expect(invoice.payment.label).toBe('declared_paid');
    expect(invoice.payment.paymentMethod).toBe('cash');
    expect(invoice.payment.reconciledIndependently).toBe(false);
    expect(invoice.payment.displayLabel).toContain('self-reported');
    expect(invoice.payment.displayLabel.toLowerCase()).not.toContain(
      'gateway-confirmed',
    );
    expect(invoice.lineItems[0]!.description).toContain('declared_paid_self_reported');
    expect(invoice.totals.totalPaise).toBe(149900);
  });

  it('labels gateway-verified payments as payment_confirmed_by_gateway', async () => {
    intents.push({
      id: 'pi-gw',
      bookingId,
      customerId,
      amountPaise: '10000',
      currency: 'INR',
      gateway: 'stub',
      status: 'captured',
      escrowHeld: false,
      paymentMethod: 'gateway',
      confirmationLabel: 'payment_confirmed_by_gateway',
    } as PaymentIntent);

    entries.push(
      {
        id: 'le-net',
        amountPaise: '8820',
        entryType: 'job_payment',
        bookingId,
        description: 'escrow_release_partner_net',
      } as LedgerEntry,
      {
        id: 'le-fee',
        amountPaise: '1000',
        entryType: 'platform_fee',
        bookingId,
        description: 'escrow_release_platform_fee',
      } as LedgerEntry,
      {
        id: 'le-tax',
        amountPaise: '180',
        entryType: 'tax',
        bookingId,
        description: 'escrow_release_tax',
      } as LedgerEntry,
    );

    const invoice = await service.getBookingInvoice(bookingId);

    expect(invoice.payment.label).toBe('payment_confirmed_by_gateway');
    expect(invoice.payment.reconciledIndependently).toBe(true);
    expect(invoice.payment.displayLabel).toBe('payment confirmed by gateway');
    expect(invoice.lineItems).toHaveLength(3);
    expect(invoice.totals.platformFeesPaise).toBe(1000);
    expect(invoice.totals.taxesPaise).toBe(180);
    expect(invoice.totals.subtotalPaise).toBe(10000);
    expect(invoice.totals.totalPaise).toBe(10000);
  });

  it('rejects invoice when booking is not yet complete', async () => {
    bookings.get(bookingId)!.status = 'IN_PROGRESS';

    await expect(service.getBookingInvoice(bookingId)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('404s for unknown booking', async () => {
    await expect(
      service.getBookingInvoice('00000000-0000-4000-8000-000000000099'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
