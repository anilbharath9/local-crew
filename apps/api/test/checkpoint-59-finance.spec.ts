import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import {
  DECLARED_PAID_LEDGER_DESCRIPTION,
  FinanceService,
} from '../src/finance/finance.service';
import { PaymentIntent } from '../src/finance/entities/payment-intent.entity';
import { LedgerAccount } from '../src/finance/entities/ledger-account.entity';
import { LedgerEntry } from '../src/finance/entities/ledger-entry.entity';
import { Booking } from '../src/booking/entities/booking.entity';
import { Partner } from '../src/partner/entities/partner.entity';
import { User } from '../src/auth/entities/user.entity';
import { StubPaymentGateway } from '../src/finance/providers/stub-payment-gateway.provider';
import { PLATFORM_LEDGER_OWNER_ID } from '../src/finance/escrow.config';

const customerId = '11111111-1111-4111-8111-111111111111';
const partnerUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const partnerId = '44444444-4444-4444-8444-444444444444';
const gatewayBookingId = '33333333-3333-4333-8333-333333333333';
const cashBookingId = '66666666-6666-4666-8666-666666666666';
const categoryId = '55555555-5555-4555-8555-555555555555';

/**
 * Checkpoint 59 — end-to-end verification of Payments, Ledger, and Finance.
 * Covers: gateway escrow settlement, cash declare (non-reconciled), wallet debit guard.
 */
describe('Checkpoint 59 — Finance and payments', () => {
  let intents: PaymentIntent[];
  let accounts: LedgerAccount[];
  let entries: LedgerEntry[];
  let bookings: Map<string, Booking>;
  let partners: Map<string, Partner>;
  let users: Map<string, User>;
  let service: FinanceService;
  let gateway: StubPaymentGateway;
  let accountSeq: number;
  let entrySeq: number;
  let intentSeq: number;
  let prevPayments: string | undefined;
  let prevFee: string | undefined;
  let prevTax: string | undefined;
  let prevWindow: string | undefined;
  let prevWithdraw: string | undefined;

  beforeEach(() => {
    prevPayments = process.env.IN_APP_PAYMENTS;
    prevFee = process.env.PLATFORM_FEE_BPS;
    prevTax = process.env.TAX_ON_FEE_BPS;
    prevWindow = process.env.ESCROW_DISPUTE_WINDOW_MS;
    prevWithdraw = process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED;

    process.env.IN_APP_PAYMENTS = 'true';
    process.env.PLATFORM_FEE_BPS = '1000';
    process.env.TAX_ON_FEE_BPS = '1800';
    process.env.ESCROW_DISPUTE_WINDOW_MS = String(60_000);
    delete process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED;

    intents = [];
    accounts = [];
    entries = [];
    accountSeq = 1;
    entrySeq = 1;
    intentSeq = 1;
    gateway = new StubPaymentGateway();

    partners = new Map([
      [
        partnerUserId,
        {
          id: partnerId,
          userId: partnerUserId,
          displayName: 'Checkpoint Partner',
        } as Partner,
      ],
    ]);

    users = new Map([
      [
        customerId,
        {
          id: customerId,
          phoneE164: '+919999900001',
          role: 'customer',
          referralCode: null,
          referredByUserId: null,
        } as User,
      ],
    ]);

    bookings = new Map([
      [
        gatewayBookingId,
        {
          id: gatewayBookingId,
          customerId,
          partnerId,
          categoryId,
          status: 'CONFIRMED',
          agreedRatePaise: '10000',
          correlationId: 'corr-cp59-gateway',
        } as Booking,
      ],
      [
        cashBookingId,
        {
          id: cashBookingId,
          customerId,
          partnerId,
          categoryId,
          status: 'SERVICE_MARKED_COMPLETE',
          agreedRatePaise: '10000',
          correlationId: 'corr-cp59-cash',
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
      save: vi.fn(async (p: Partner) => {
        partners.set(p.userId, { ...p });
        return { ...p };
      }),
    };

    const mockBookingRepo = {
      findOne: vi.fn(async ({ where }: { where: { id: string } }) =>
        bookings.get(where.id) ? { ...bookings.get(where.id)! } : null,
      ),
      find: vi.fn(async ({ where }: { where: { partnerId?: string } }) =>
        [...bookings.values()]
          .filter((b) => !where.partnerId || b.partnerId === where.partnerId)
          .map((b) => ({ ...b })),
      ),
      save: vi.fn(async (b: Booking) => {
        bookings.set(b.id, { ...b });
        return { ...b };
      }),
    };

    const mockAccountRepo = {
      findOne: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.id) {
          const byId = accounts.find((a) => a.id === where.id);
          return byId ? { ...byId } : null;
        }
        const found = accounts.find(
          (a) =>
            a.ownerType === where.ownerType &&
            a.ownerId === where.ownerId &&
            a.accountType === where.accountType,
        );
        return found ? { ...found } : null;
      }),
      create: vi.fn((d: Partial<LedgerAccount>) => ({ ...d }) as LedgerAccount),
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
            if (where.bookingId && e.bookingId !== where.bookingId) {
              return false;
            }
            return true;
          })
          .map((e) => ({ ...e }));
      }),
      create: vi.fn((d: Partial<LedgerEntry>) => ({ ...d }) as LedgerEntry),
      save: vi.fn(async (entity: LedgerEntry) => {
        const saved = {
          ...entity,
          id: entity.id ?? `le-${entrySeq++}`,
          createdAt: entity.createdAt ?? new Date(),
          immutable: true,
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
            if (where.escrowHeld != null && i.escrowHeld !== where.escrowHeld) {
              return false;
            }
            return true;
          })
          .map((i) => ({ ...i })),
      ),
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
        if (where.bookingId) {
          return intents.find((i) => i.bookingId === where.bookingId) ?? null;
        }
        return null;
      }),
      create: vi.fn((d: Partial<PaymentIntent>) => ({ ...d }) as PaymentIntent),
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

    const mockUserRepo = {
      findOne: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.id) {
          return users.get(where.id) ? { ...users.get(where.id)! } : null;
        }
        return null;
      }),
      save: vi.fn(async (entity: User) => {
        users.set(entity.id, { ...entity });
        return { ...entity };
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
      gateway,
      null,
      null,
      mockUserRepo as any,
      null,
      null,
      null,
    );
  });

  afterEach(() => {
    if (prevPayments === undefined) delete process.env.IN_APP_PAYMENTS;
    else process.env.IN_APP_PAYMENTS = prevPayments;
    if (prevFee === undefined) delete process.env.PLATFORM_FEE_BPS;
    else process.env.PLATFORM_FEE_BPS = prevFee;
    if (prevTax === undefined) delete process.env.TAX_ON_FEE_BPS;
    else process.env.TAX_ON_FEE_BPS = prevTax;
    if (prevWindow === undefined) delete process.env.ESCROW_DISPUTE_WINDOW_MS;
    else process.env.ESCROW_DISPUTE_WINDOW_MS = prevWindow;
    if (prevWithdraw === undefined) delete process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED;
    else process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED = prevWithdraw;
  });

  it('gateway flow: confirmed → capture → complete → customer confirm → escrow release → ledger balanced', async () => {
    // CONFIRMED booking + customer creates gateway payment (stub auto-captures)
    const intent = await service.createPayment(customerId, {
      bookingId: gatewayBookingId,
      amountPaise: 10_000,
      idempotencyKey: 'cp59-gateway-1',
    });
    expect(intent.status).toBe('captured');
    expect(intent.confirmationLabel).toBe('payment_confirmed_by_gateway');
    expect(intent.escrowHeld).toBe(false);

    const held = await service.holdEscrowForBooking(gatewayBookingId);
    expect(held).toHaveLength(1);
    expect(held[0]!.escrowHeld).toBe(true);

    // SERVICE_MARKED_COMPLETE → schedule dispute window
    bookings.set(gatewayBookingId, {
      ...bookings.get(gatewayBookingId)!,
      status: 'SERVICE_MARKED_COMPLETE',
    });
    const scheduledAt = new Date('2026-06-15T10:00:00.000Z');
    const scheduled = await service.scheduleEscrowAutoRelease(
      gatewayBookingId,
      scheduledAt,
    );
    expect(scheduled[0]!.escrowReleaseDueAt!.getTime()).toBe(
      scheduledAt.getTime() + 60_000,
    );

    // CUSTOMER_CONFIRMED → release escrow
    bookings.set(gatewayBookingId, {
      ...bookings.get(gatewayBookingId)!,
      status: 'CUSTOMER_CONFIRMED',
    });
    const release = await service.releaseEscrowForBooking(gatewayBookingId, {
      reason: 'customer_confirmed_escrow_release',
    });

    expect(release.intents[0]!.escrowHeld).toBe(false);
    expect(release.intents[0]!.escrowReleasedAt).toBeTruthy();
    expect(release.entries).toHaveLength(3);

    const amounts = release.entries.map((e) => Number(e.amountPaise));
    const sum = amounts.reduce((a, b) => a + b, 0);
    expect(sum).toBe(10_000); // double-entry settlement balances to gross

    const byType = Object.fromEntries(
      release.entries.map((e) => [e.entryType, Number(e.amountPaise)]),
    );
    expect(byType.job_payment).toBe(8820);
    expect(byType.platform_fee).toBe(1000);
    expect(byType.tax).toBe(180);

    const status = await service.getBookingPaymentStatus(gatewayBookingId);
    expect(status.paymentStatus).toBe('payment_confirmed_by_gateway');
    expect(status.reconciledIndependently).toBe(true);
    expect(status.displayLabel).not.toMatch(/self-reported/i);
  });

  it('cash/offline flow: partner declare → declared_paid, self-reported ledger, never gateway-confirmed', async () => {
    const result = await service.recordDeclaredPayment(
      partnerUserId,
      cashBookingId,
      {
        paymentMethod: 'cash',
        amountPaise: 10_000,
        note: 'Collected at door',
      },
    );

    expect(result.intent.confirmationLabel).toBe('declared_paid');
    expect(result.intent.paymentMethod).toBe('cash');
    expect(result.intent.escrowHeld).toBe(false);
    expect(result.ledgerEntry.description).toContain(DECLARED_PAID_LEDGER_DESCRIPTION);
    expect(result.paymentStatus.paymentStatus).toBe('declared_paid');
    expect(result.paymentStatus.reconciledIndependently).toBe(false);
    expect(result.paymentStatus.displayLabel).toMatch(/self-reported/i);
    expect(result.paymentStatus.displayLabel).not.toMatch(/gateway-confirmed/i);

    // Declared cash must never enter escrow release path as gateway settlement
    const held = await service.holdEscrowForBooking(cashBookingId);
    expect(held).toHaveLength(0);

    const status = await service.getBookingPaymentStatus(cashBookingId);
    expect(status.confirmationLabel).toBe('declared_paid');
    expect(status.reconciledIndependently).toBe(false);

    const declaredAcct = accounts.find((a) => a.accountType === 'declared_cash');
    expect(declaredAcct?.ownerId).toBe(PLATFORM_LEDGER_OWNER_ID);
    expect(result.ledgerEntry.debitAccountId).toBe(declaredAcct!.id);
  });

  it('wallet debit guard: credit ₹100 → debit ₹101 rejected; balance unchanged', async () => {
    const credit = await service.processWalletTransaction(customerId, {
      type: 'credit',
      amountPaise: 10_000, // ₹100
      category: 'platform_credit',
    });
    expect(credit.balancePaise).toBe(10_000);

    await expect(
      service.processWalletTransaction(customerId, {
        type: 'debit',
        amountPaise: 10_100, // ₹101
        category: 'spend',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const after = await service.getWalletBalance(customerId);
    expect(after.balancePaise).toBe(10_000);

    // Exact spend of remaining balance still allowed
    const spend = await service.processWalletTransaction(customerId, {
      type: 'debit',
      amountPaise: 10_000,
      category: 'spend',
    });
    expect(spend.balancePaise).toBe(0);
  });
});
