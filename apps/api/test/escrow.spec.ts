import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FinanceService } from '../src/finance/finance.service';
import { PaymentIntent } from '../src/finance/entities/payment-intent.entity';
import { LedgerAccount } from '../src/finance/entities/ledger-account.entity';
import { LedgerEntry } from '../src/finance/entities/ledger-entry.entity';
import { Booking } from '../src/booking/entities/booking.entity';
import {
  isInAppPaymentsEnabled,
  splitEscrowSettlement,
} from '../src/finance/escrow.config';

const bookingId = '33333333-3333-4333-8333-333333333333';
const partnerId = '44444444-4444-4444-8444-444444444444';
const customerId = '11111111-1111-4111-8111-111111111111';

describe('Escrow settlement math', () => {
  it('splits gross into integer net + fee + tax that sum to gross', () => {
    const split = splitEscrowSettlement(10_000, 1000, 1800);
    expect(split.feePaise).toBe(1000);
    expect(split.taxPaise).toBe(180);
    expect(split.netPaise).toBe(8820);
    expect(split.netPaise + split.feePaise + split.taxPaise).toBe(10_000);
  });
});

describe('Regulated escrow (Task 53 / Req 40.4)', () => {
  let intents: PaymentIntent[];
  let accounts: LedgerAccount[];
  let entries: LedgerEntry[];
  let bookings: Map<string, Booking>;
  let service: FinanceService;
  let prevFlag: string | undefined;

  beforeEach(() => {
    prevFlag = process.env.IN_APP_PAYMENTS;
    process.env.IN_APP_PAYMENTS = 'true';
    process.env.PLATFORM_FEE_BPS = '1000';
    process.env.TAX_ON_FEE_BPS = '1800';
    process.env.ESCROW_DISPUTE_WINDOW_MS = String(60_000);

    intents = [];
    accounts = [];
    entries = [];
    let accountSeq = 1;
    let entrySeq = 1;
    bookings = new Map([
      [
        bookingId,
        {
          id: bookingId,
          customerId,
          partnerId,
          categoryId: '55555555-5555-4555-8555-555555555555',
          status: 'CONFIRMED',
          agreedRatePaise: '10000',
          correlationId: 'corr-escrow-1',
        } as Booking,
      ],
    ]);

    intents.push({
      id: 'pi-1',
      bookingId,
      customerId,
      amountPaise: '10000',
      currency: 'INR',
      gateway: 'stub',
      gatewayOrderId: 'stub_order_1',
      status: 'captured',
      escrowHeld: false,
      paymentMethod: 'gateway',
      confirmationLabel: 'payment_confirmed_by_gateway',
    } as PaymentIntent);

    const mockIntentRepo = {
      find: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return intents
          .filter((i) => {
            if (where.bookingId && i.bookingId !== where.bookingId) return false;
            if (where.escrowHeld != null && i.escrowHeld !== where.escrowHeld) return false;
            return true;
          })
          .map((i) => ({ ...i }));
      }),
      findOne: vi.fn(async () => null),
      save: vi.fn(async (entity: PaymentIntent) => {
        const idx = intents.findIndex((i) => i.id === entity.id);
        if (idx >= 0) intents[idx] = { ...entity };
        else intents.push({ ...entity });
        return { ...entity };
      }),
      create: vi.fn((d: Partial<PaymentIntent>) => ({ ...d }) as PaymentIntent),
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
          id: entity.id ?? `acc-${accountSeq++}`,
          createdAt: new Date(),
        } as LedgerAccount;
        const idx = accounts.findIndex((a) => a.id === saved.id);
        if (idx >= 0) accounts[idx] = saved;
        else accounts.push(saved);
        return { ...saved };
      }),
    };

    const mockEntryRepo = {
      create: vi.fn((d: Partial<LedgerEntry>) => ({ ...d }) as LedgerEntry),
      save: vi.fn(async (entity: LedgerEntry) => {
        const saved = {
          ...entity,
          id: entity.id ?? `le-${entrySeq++}`,
          createdAt: new Date(),
          immutable: true,
        } as LedgerEntry;
        entries.push(saved);
        return { ...saved };
      }),
      find: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.creditAccountId) {
          return entries.filter((e) => e.creditAccountId === where.creditAccountId);
        }
        if (where.debitAccountId) {
          return entries.filter((e) => e.debitAccountId === where.debitAccountId);
        }
        return [...entries];
      }),
    };

    service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), save: vi.fn() } as any,
      { verify: vi.fn() } as any,
      mockAccountRepo as any,
      mockEntryRepo as any,
      mockIntentRepo as any,
      {
        findOne: vi.fn(async ({ where }: { where: { id: string } }) =>
          bookings.get(where.id) ? { ...bookings.get(where.id)! } : null,
        ),
      } as any,
      {
        createOrder: vi.fn(),
        verifyWebhookSignature: vi.fn(() => true),
        parseWebhookEvent: vi.fn(),
      } as any,
    );
  });

  afterEach(() => {
    if (prevFlag === undefined) delete process.env.IN_APP_PAYMENTS;
    else process.env.IN_APP_PAYMENTS = prevFlag;
  });

  it('holds escrow on payment intents when in_app_payments is enabled', async () => {
    expect(isInAppPaymentsEnabled()).toBe(true);
    const held = await service.holdEscrowForBooking(bookingId);
    expect(held).toHaveLength(1);
    expect(held[0]!.escrowHeld).toBe(true);
    expect(intents[0]!.escrowHeld).toBe(true);
  });

  it('does not hold escrow when feature flag is off', async () => {
    process.env.IN_APP_PAYMENTS = 'false';
    const held = await service.holdEscrowForBooking(bookingId);
    expect(held).toHaveLength(0);
    expect(intents[0]!.escrowHeld).toBe(false);
  });

  it('schedules dispute-window due_at after SERVICE_MARKED_COMPLETE path', async () => {
    await service.holdEscrowForBooking(bookingId);
    const now = new Date('2026-06-15T10:00:00.000Z');
    const scheduled = await service.scheduleEscrowAutoRelease(bookingId, now);
    expect(scheduled[0]!.escrowReleaseDueAt!.getTime()).toBe(now.getTime() + 60_000);
  });

  it('releases escrow on customer confirm with fee/tax ledger entries', async () => {
    await service.holdEscrowForBooking(bookingId);
    bookings.set(bookingId, {
      ...bookings.get(bookingId)!,
      status: 'CUSTOMER_CONFIRMED',
    });

    const result = await service.releaseEscrowForBooking(bookingId, {
      reason: 'customer_confirmed_escrow_release',
    });

    expect(result.intents).toHaveLength(1);
    expect(result.intents[0]!.escrowHeld).toBe(false);
    expect(result.intents[0]!.escrowReleasedAt).toBeTruthy();
    expect(result.entries.length).toBe(3);

    const byType = Object.fromEntries(
      result.entries.map((e) => [e.entryType, Number(e.amountPaise)]),
    );
    expect(byType.job_payment).toBe(8820);
    expect(byType.platform_fee).toBe(1000);
    expect(byType.tax).toBe(180);

    const debitTotal = result.entries.reduce((s, e) => s + Number(e.amountPaise), 0);
    const creditTotal = debitTotal;
    expect(debitTotal).toBe(10_000);
    expect(creditTotal).toBe(10_000);
  });

  it('auto-releases after dispute window when not disputed', async () => {
    await service.holdEscrowForBooking(bookingId);
    const scheduledAt = new Date('2026-06-15T10:00:00.000Z');
    await service.scheduleEscrowAutoRelease(bookingId, scheduledAt);
    bookings.set(bookingId, {
      ...bookings.get(bookingId)!,
      status: 'SERVICE_MARKED_COMPLETE',
    });

    const afterWindow = new Date(scheduledAt.getTime() + 61_000);
    const count = await service.autoReleaseExpiredEscrows(afterWindow);
    expect(count).toBe(1);
    expect(intents[0]!.escrowHeld).toBe(false);
    expect(intents[0]!.escrowReleasedAt).toBeTruthy();
    expect(entries.length).toBeGreaterThan(0);
  });

  it('does not auto-release when booking is DISPUTED', async () => {
    await service.holdEscrowForBooking(bookingId);
    const scheduledAt = new Date('2026-06-15T10:00:00.000Z');
    await service.scheduleEscrowAutoRelease(bookingId, scheduledAt);
    bookings.set(bookingId, {
      ...bookings.get(bookingId)!,
      status: 'DISPUTED',
    });

    const count = await service.autoReleaseExpiredEscrows(
      new Date(scheduledAt.getTime() + 61_000),
    );
    expect(count).toBe(0);
    expect(intents[0]!.escrowHeld).toBe(true);
  });

  it('never releases declared_paid (cash) intents via escrow path', async () => {
    intents[0]!.paymentMethod = 'cash';
    intents[0]!.confirmationLabel = 'declared_paid';
    const held = await service.holdEscrowForBooking(bookingId);
    expect(held).toHaveLength(0);
  });
});
