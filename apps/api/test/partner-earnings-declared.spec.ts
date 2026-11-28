import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  DECLARED_PAID_LEDGER_DESCRIPTION,
  FinanceService,
} from '../src/finance/finance.service';
import { PaymentIntent } from '../src/finance/entities/payment-intent.entity';
import { LedgerAccount } from '../src/finance/entities/ledger-account.entity';
import { LedgerEntry } from '../src/finance/entities/ledger-entry.entity';
import { Booking } from '../src/booking/entities/booking.entity';
import { Partner } from '../src/partner/entities/partner.entity';
import { PLATFORM_LEDGER_OWNER_ID } from '../src/finance/escrow.config';

const partnerUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const partnerId = '44444444-4444-4444-8444-444444444444';
const customerId = '11111111-1111-4111-8111-111111111111';
const bookingId = '33333333-3333-4333-8333-333333333333';
const otherBookingId = '66666666-6666-4666-8666-666666666666';

describe('Partner earnings + declared payments (Task 55)', () => {
  let intents: PaymentIntent[];
  let accounts: LedgerAccount[];
  let entries: LedgerEntry[];
  let bookings: Map<string, Booking>;
  let partners: Map<string, Partner>;
  let service: FinanceService;
  let accountSeq: number;
  let entrySeq: number;
  let intentSeq: number;

  beforeEach(() => {
    intents = [];
    accounts = [];
    entries = [];
    accountSeq = 1;
    entrySeq = 1;
    intentSeq = 1;

    partners = new Map([
      [
        partnerUserId,
        {
          id: partnerId,
          userId: partnerUserId,
          displayName: 'Cash Partner',
        } as Partner,
      ],
    ]);

    bookings = new Map([
      [
        bookingId,
        {
          id: bookingId,
          customerId,
          partnerId,
          categoryId: '55555555-5555-4555-8555-555555555555',
          status: 'CUSTOMER_CONFIRMED',
          agreedRatePaise: '10000',
          correlationId: 'corr-declare-1',
        } as Booking,
      ],
      [
        otherBookingId,
        {
          id: otherBookingId,
          customerId,
          partnerId,
          categoryId: '55555555-5555-4555-8555-555555555555',
          status: 'CONFIRMED',
          agreedRatePaise: '5000',
          correlationId: 'corr-declare-2',
        } as Booking,
      ],
    ]);

    const mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.userId) {
          return partners.get(where.userId)
            ? { ...partners.get(where.userId)! }
            : null;
        }
        if (where.id) {
          for (const p of partners.values()) {
            if (p.id === where.id) return { ...p };
          }
        }
        return null;
      }),
    };

    const mockBookingRepo = {
      findOne: vi.fn(async ({ where }: { where: { id: string } }) =>
        bookings.get(where.id) ? { ...bookings.get(where.id)! } : null,
      ),
      find: vi.fn(async ({ where }: { where: { partnerId: string } }) =>
        [...bookings.values()]
          .filter((b) => b.partnerId === where.partnerId)
          .map((b) => ({ id: b.id })),
      ),
    };

    const mockAccountRepo = {
      findOne: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.id) {
          return accounts.find((a) => a.id === where.id)
            ? { ...accounts.find((a) => a.id === where.id)! }
            : null;
        }
        const found = accounts.find(
          (a) =>
            a.ownerType === where.ownerType &&
            a.ownerId === where.ownerId &&
            a.accountType === where.accountType,
        );
        return found ? { ...found } : null;
      }),
      create: vi.fn((data: Partial<LedgerAccount>) => ({ ...data }) as LedgerAccount),
      save: vi.fn(async (entity: LedgerAccount) => {
        const saved = {
          ...entity,
          id: entity.id ?? `acct-${accountSeq++}`,
          createdAt: entity.createdAt ?? new Date(),
        } as LedgerAccount;
        const idx = accounts.findIndex((a) => a.id === saved.id);
        if (idx >= 0) accounts[idx] = saved;
        else accounts.push(saved);
        return { ...saved };
      }),
    };

    const mockEntryRepo = {
      find: vi.fn(async (opts?: { where?: Record<string, unknown> }) => {
        if (!opts?.where) return entries.map((e) => ({ ...e }));
        const where = opts.where;
        return entries
          .filter((e) => {
            if (where.creditAccountId && e.creditAccountId !== where.creditAccountId) {
              return false;
            }
            if (where.debitAccountId && e.debitAccountId !== where.debitAccountId) {
              return false;
            }
            if (where.bookingId) {
              const bid = where.bookingId as { value?: string[] } | string;
              const ids =
                typeof bid === 'object' && bid != null && 'value' in bid
                  ? (bid as { value: string[] }).value
                  : typeof bid === 'string'
                    ? [bid]
                    : null;
              if (ids && (!e.bookingId || !ids.includes(e.bookingId))) return false;
            }
            return true;
          })
          .map((e) => ({ ...e }));
      }),
      create: vi.fn((data: Partial<LedgerEntry>) => ({ ...data }) as LedgerEntry),
      save: vi.fn(async (entity: LedgerEntry) => {
        const saved = {
          ...entity,
          id: entity.id ?? `le-${entrySeq++}`,
          createdAt: entity.createdAt ?? new Date(),
        } as LedgerEntry;
        entries.push(saved);
        return { ...saved };
      }),
    };

    const mockIntentRepo = {
      find: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        intents
          .filter((i) => {
            if (where.bookingId && i.bookingId !== where.bookingId) return false;
            return true;
          })
          .map((i) => ({ ...i })),
      ),
      findOne: vi.fn(async () => null),
      create: vi.fn((data: Partial<PaymentIntent>) => ({ ...data }) as PaymentIntent),
      save: vi.fn(async (entity: PaymentIntent) => {
        const saved = {
          ...entity,
          id: entity.id ?? `pi-${intentSeq++}`,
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
      mockPartnerRepo as any,
      { verify: vi.fn() } as any,
      mockAccountRepo as any,
      mockEntryRepo as any,
      mockIntentRepo as any,
      mockBookingRepo as any,
      { createOrder: vi.fn() } as any,
    );
  });

  it('recordDeclaredPayment stores declared_paid + self-reported ledger row', async () => {
    const result = await service.recordDeclaredPayment(partnerUserId, bookingId, {
      paymentMethod: 'cash',
      amountPaise: 10000,
      note: 'Collected at site',
    });

    expect(result.intent.confirmationLabel).toBe('declared_paid');
    expect(result.intent.paymentMethod).toBe('cash');
    expect(result.intent.status).toBe('captured');
    expect(result.intent.escrowHeld).toBe(false);
    expect(result.ledgerEntry.entryType).toBe('job_payment');
    expect(result.ledgerEntry.description).toContain(DECLARED_PAID_LEDGER_DESCRIPTION);
    expect(result.ledgerEntry.description).toContain('method=cash');
    expect(result.paymentStatus.paymentStatus).toBe('declared_paid');
    expect(result.paymentStatus.reconciledIndependently).toBe(false);
    expect(result.paymentStatus.displayLabel).toContain('self-reported');
    expect(result.paymentStatus.displayLabel).not.toMatch(/gateway-confirmed/i);

    const declaredAcct = accounts.find((a) => a.accountType === 'declared_cash');
    const earningsAcct = accounts.find(
      (a) => a.accountType === 'earnings' && a.ownerId === partnerId,
    );
    expect(declaredAcct?.ownerId).toBe(PLATFORM_LEDGER_OWNER_ID);
    expect(result.ledgerEntry.debitAccountId).toBe(declaredAcct!.id);
    expect(result.ledgerEntry.creditAccountId).toBe(earningsAcct!.id);
  });

  it('rejects duplicate declare for the same booking', async () => {
    await service.recordDeclaredPayment(partnerUserId, bookingId, {
      paymentMethod: 'upi_offline',
    });

    await expect(
      service.recordDeclaredPayment(partnerUserId, bookingId, {
        paymentMethod: 'cash',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects declare when gateway payment already confirmed', async () => {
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

    try {
      await service.recordDeclaredPayment(partnerUserId, bookingId, {
        paymentMethod: 'cash',
      });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getResponse()).toMatchObject({
        code: 'GATEWAY_PAYMENT_ALREADY_CONFIRMED',
      });
    }
  });

  it('rejects declare from a non-assigned partner', async () => {
    partners.set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', {
      id: '99999999-9999-4999-8999-999999999999',
      userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      displayName: 'Other',
    } as Partner);

    await expect(
      service.recordDeclaredPayment(
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        bookingId,
        { paymentMethod: 'cash' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('getPartnerEarnings aggregates ledger totals for the partner', async () => {
    await service.recordDeclaredPayment(partnerUserId, bookingId, {
      paymentMethod: 'cash',
      amountPaise: 10000,
    });

    // Simulate gateway escrow split on the other booking
    const earnings = accounts.find(
      (a) => a.accountType === 'earnings' && a.ownerId === partnerId,
    )!;
    const feeAcct = await service.getOrCreateLedgerAccount(
      'platform',
      PLATFORM_LEDGER_OWNER_ID,
      'platform_fee',
    );
    const taxAcct = await service.getOrCreateLedgerAccount(
      'platform',
      PLATFORM_LEDGER_OWNER_ID,
      'tax',
    );
    const escrowAcct = await service.getOrCreateLedgerAccount(
      'platform',
      PLATFORM_LEDGER_OWNER_ID,
      'escrow',
    );

    await service.createLedgerEntry({
      debitAccountId: escrowAcct.id,
      creditAccountId: earnings.id,
      amountPaise: 4410,
      entryType: 'job_payment',
      bookingId: otherBookingId,
      correlationId: 'corr-gw',
      description: 'escrow_release_partner_net',
    });
    await service.createLedgerEntry({
      debitAccountId: escrowAcct.id,
      creditAccountId: feeAcct.id,
      amountPaise: 500,
      entryType: 'platform_fee',
      bookingId: otherBookingId,
      correlationId: 'corr-gw',
    });
    await service.createLedgerEntry({
      debitAccountId: escrowAcct.id,
      creditAccountId: taxAcct.id,
      amountPaise: 90,
      entryType: 'tax',
      bookingId: otherBookingId,
      correlationId: 'corr-gw',
    });

    const summary = await service.getPartnerEarnings(partnerUserId);

    expect(summary.partnerId).toBe(partnerId);
    expect(summary.gross_service_value_paise).toBe(10000 + 4410 + 500 + 90);
    expect(summary.platform_fees_paise).toBe(500);
    expect(summary.taxes_paise).toBe(90);
    expect(summary.refunds_paise).toBe(0);
    expect(summary.net_settlement_paise).toBe(10000 + 4410);
    expect(summary.payment_label_legend.declared_paid).toContain('self-reported');
    expect(summary.payment_label_legend.payment_confirmed_by_gateway).toBe(
      'gateway-verified',
    );
  });

  it('getBookingPaymentStatus distinguishes declared vs gateway vs unpaid', async () => {
    const unpaid = await service.getBookingPaymentStatus(bookingId);
    expect(unpaid.paymentStatus).toBe('unpaid');
    expect(unpaid.reconciledIndependently).toBe(false);

    await service.recordDeclaredPayment(partnerUserId, bookingId, {
      paymentMethod: 'card_offline',
    });
    const declared = await service.getBookingPaymentStatus(bookingId);
    expect(declared.confirmationLabel).toBe('declared_paid');
    expect(declared.reconciledIndependently).toBe(false);

    intents.length = 0;
    intents.push({
      id: 'pi-gw-2',
      bookingId: otherBookingId,
      customerId,
      amountPaise: '5000',
      currency: 'INR',
      gateway: 'stub',
      status: 'captured',
      escrowHeld: false,
      paymentMethod: 'gateway',
      confirmationLabel: 'payment_confirmed_by_gateway',
    } as PaymentIntent);

    const gateway = await service.getBookingPaymentStatus(otherBookingId);
    expect(gateway.confirmationLabel).toBe('payment_confirmed_by_gateway');
    expect(gateway.reconciledIndependently).toBe(true);
    expect(gateway.displayLabel).toBe('payment confirmed by gateway');
  });

  it('getPartnerEarnings 404s when partner profile missing', async () => {
    await expect(
      service.getPartnerEarnings('00000000-0000-4000-8000-000000000099'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
