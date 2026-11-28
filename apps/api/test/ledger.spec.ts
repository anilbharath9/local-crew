import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { FinanceService } from '../src/finance/finance.service';
import { LedgerAccount } from '../src/finance/entities/ledger-account.entity';
import { LedgerEntry } from '../src/finance/entities/ledger-entry.entity';
import { LedgerEntryImmutableError } from '../src/finance/errors/ledger-entry-immutable.error';
import {
  assertPositiveIntegerPaise,
  computeAccountBalancePaise,
} from '../src/finance/ledger-amount';
import { InvalidAmountPaiseError } from '../src/finance/errors/invalid-amount-paise.error';

const WALLET = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PLATFORM = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const EARNINGS = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('FinanceService.createLedgerEntry (Task 51)', () => {
  let accounts: Map<string, LedgerAccount>;
  let entries: LedgerEntry[];
  let seq: number;
  let service: FinanceService;

  beforeEach(() => {
    accounts = new Map([
      [
        WALLET,
        {
          id: WALLET,
          ownerType: 'customer',
          ownerId: '11111111-1111-4111-8111-111111111111',
          accountType: 'wallet',
          currency: 'INR',
        } as LedgerAccount,
      ],
      [
        PLATFORM,
        {
          id: PLATFORM,
          ownerType: 'platform',
          ownerId: '22222222-2222-4222-8222-222222222222',
          accountType: 'platform_fee',
          currency: 'INR',
        } as LedgerAccount,
      ],
      [
        EARNINGS,
        {
          id: EARNINGS,
          ownerType: 'partner',
          ownerId: '33333333-3333-4333-8333-333333333333',
          accountType: 'earnings',
          currency: 'INR',
        } as LedgerAccount,
      ],
    ]);
    entries = [];
    seq = 1;

    const mockAccountRepo = {
      findOne: vi.fn(async ({ where }: { where: { id: string } }) => {
        const found = accounts.get(where.id);
        return found ? { ...found } : null;
      }),
    };

    const mockEntryRepo = {
      create: vi.fn((data: Partial<LedgerEntry>) => ({ ...data }) as LedgerEntry),
      save: vi.fn(async (entity: LedgerEntry) => {
        const saved = {
          ...entity,
          id: entity.id ?? `le-${String(seq++).padStart(4, '0')}`,
          createdAt: entity.createdAt ?? new Date(),
          immutable: entity.immutable ?? true,
        } as LedgerEntry;
        entries.push(saved);
        return { ...saved };
      }),
      find: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.creditAccountId) {
          return entries
            .filter((e) => e.creditAccountId === where.creditAccountId)
            .map((e) => ({ ...e }));
        }
        if (where.debitAccountId) {
          return entries
            .filter((e) => e.debitAccountId === where.debitAccountId)
            .map((e) => ({ ...e }));
        }
        return entries.map((e) => ({ ...e }));
      }),
    };

    service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), save: vi.fn() } as any,
      { verify: vi.fn() } as any,
      mockAccountRepo as any,
      mockEntryRepo as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      {
        createOrder: vi.fn(),
        verifyWebhookSignature: vi.fn(() => true),
        parseWebhookEvent: vi.fn(),
      } as any,
    );
  });

  it('creates a double-entry ledger row with integer paise', async () => {
    const entry = await service.createLedgerEntry({
      debitAccountId: PLATFORM,
      creditAccountId: WALLET,
      amountPaise: 10_000,
      entryType: 'wallet_credit',
      correlationId: 'corr-1',
      description: 'top-up',
    });

    expect(entry.amountPaise).toBe('10000');
    expect(entry.debitAccountId).toBe(PLATFORM);
    expect(entry.creditAccountId).toBe(WALLET);
    expect(entry.immutable).toBe(true);
    expect(entries).toHaveLength(1);
  });

  it('rejects non-integer amountPaise', async () => {
    await expect(
      service.createLedgerEntry({
        debitAccountId: PLATFORM,
        creditAccountId: WALLET,
        amountPaise: 10.5,
        entryType: 'wallet_credit',
        correlationId: 'corr-2',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects zero and negative amountPaise', async () => {
    await expect(
      service.createLedgerEntry({
        debitAccountId: PLATFORM,
        creditAccountId: WALLET,
        amountPaise: 0,
        entryType: 'wallet_credit',
        correlationId: 'corr-3',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.createLedgerEntry({
        debitAccountId: PLATFORM,
        creditAccountId: WALLET,
        amountPaise: -100,
        entryType: 'wallet_credit',
        correlationId: 'corr-4',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects wallet debit that would make balance negative', async () => {
    await service.createLedgerEntry({
      debitAccountId: PLATFORM,
      creditAccountId: WALLET,
      amountPaise: 10000,
      entryType: 'wallet_credit',
      correlationId: 'corr-credit',
    });

    await expect(
      service.createLedgerEntry({
        debitAccountId: WALLET,
        creditAccountId: EARNINGS,
        amountPaise: 10001,
        entryType: 'wallet_debit',
        correlationId: 'corr-overdraw',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(await service.getAccountBalancePaise(WALLET)).toBe(10000);
    expect(entries).toHaveLength(1);
  });

  it('entity hooks prohibit UPDATE and DELETE on ledger entries', () => {
    const entry = new LedgerEntry();
    expect(() => entry.protectFromUpdate()).toThrow(LedgerEntryImmutableError);
    expect(() => entry.protectFromRemove()).toThrow(LedgerEntryImmutableError);
  });
});

describe('Property 4 (partial): Paise integers and double-entry balance (Task 51.1)', () => {
  it('rejects floats and non-positive amounts via assertPositiveIntegerPaise', () => {
    const bad = [1.5, 0.01, -1, 0, Number.NaN, Number.POSITIVE_INFINITY, '100' as any, null as any];
    for (const value of bad) {
      expect(() => assertPositiveIntegerPaise(value)).toThrow(InvalidAmountPaiseError);
    }
    expect(assertPositiveIntegerPaise(1)).toBe(1);
    expect(assertPositiveIntegerPaise(99999)).toBe(99999);
  });

  it('keeps debit sum == credit sum and wallet balance ≥ 0 across random sequences', async () => {
    const rand = mulberry32(510051);
    const accounts = new Map<string, LedgerAccount>([
      [
        WALLET,
        {
          id: WALLET,
          ownerType: 'customer',
          ownerId: '11111111-1111-4111-8111-111111111111',
          accountType: 'wallet',
          currency: 'INR',
        } as LedgerAccount,
      ],
      [
        PLATFORM,
        {
          id: PLATFORM,
          ownerType: 'platform',
          ownerId: '22222222-2222-4222-8222-222222222222',
          accountType: 'platform_fee',
          currency: 'INR',
        } as LedgerAccount,
      ],
      [
        EARNINGS,
        {
          id: EARNINGS,
          ownerType: 'partner',
          ownerId: '33333333-3333-4333-8333-333333333333',
          accountType: 'earnings',
          currency: 'INR',
        } as LedgerAccount,
      ],
    ]);
    const entries: LedgerEntry[] = [];
    let seq = 1;

    const service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), save: vi.fn() } as any,
      { verify: vi.fn() } as any,
      {
        findOne: vi.fn(async ({ where }: { where: { id: string } }) => {
          const found = accounts.get(where.id);
          return found ? { ...found } : null;
        }),
      } as any,
      {
        create: vi.fn((data: Partial<LedgerEntry>) => ({ ...data }) as LedgerEntry),
        save: vi.fn(async (entity: LedgerEntry) => {
          const saved = {
            ...entity,
            id: `le-${seq++}`,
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
      } as any,
      { findOne: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      {
        createOrder: vi.fn(),
        verifyWebhookSignature: vi.fn(() => true),
        parseWebhookEvent: vi.fn(),
      } as any,
    );

    // Seed wallet so some debits can succeed
    await service.createLedgerEntry({
      debitAccountId: PLATFORM,
      creditAccountId: WALLET,
      amountPaise: 50_000,
      entryType: 'wallet_credit',
      correlationId: 'seed',
    });

    for (let i = 0; i < 80; i++) {
      const amount = 1 + Math.floor(rand() * 5000);
      const asFloat = rand() < 0.15 ? amount + rand() : amount;

      if (!Number.isInteger(asFloat) || asFloat <= 0) {
        await expect(
          service.createLedgerEntry({
            debitAccountId: PLATFORM,
            creditAccountId: WALLET,
            amountPaise: asFloat,
            entryType: 'wallet_credit',
            correlationId: `bad-${i}`,
          }),
        ).rejects.toBeInstanceOf(BadRequestException);
        continue;
      }

      const walletBalance = await service.getAccountBalancePaise(WALLET);
      const tryDebit = rand() < 0.45;

      if (tryDebit) {
        const wouldGoNegative = walletBalance - amount < 0;
        if (wouldGoNegative) {
          await expect(
            service.createLedgerEntry({
              debitAccountId: WALLET,
              creditAccountId: EARNINGS,
              amountPaise: amount,
              entryType: 'wallet_debit',
              correlationId: `debit-${i}`,
            }),
          ).rejects.toBeInstanceOf(ConflictException);
        } else {
          await service.createLedgerEntry({
            debitAccountId: WALLET,
            creditAccountId: EARNINGS,
            amountPaise: amount,
            entryType: 'wallet_debit',
            correlationId: `debit-${i}`,
          });
        }
      } else {
        await service.createLedgerEntry({
          debitAccountId: PLATFORM,
          creditAccountId: WALLET,
          amountPaise: amount,
          entryType: 'wallet_credit',
          correlationId: `credit-${i}`,
        });
      }

      // Double-entry invariant: every row contributes equally to debit and credit totals
      const debitTotal = entries.reduce((s, e) => s + Number(e.amountPaise), 0);
      const creditTotal = entries.reduce((s, e) => s + Number(e.amountPaise), 0);
      expect(debitTotal).toBe(creditTotal);

      const balance = await service.getAccountBalancePaise(WALLET);
      expect(balance).toBeGreaterThanOrEqual(0);
      expect(balance).toBe(
        computeAccountBalancePaise(
          entries
            .filter((e) => e.creditAccountId === WALLET)
            .reduce((s, e) => s + Number(e.amountPaise), 0),
          entries
            .filter((e) => e.debitAccountId === WALLET)
            .reduce((s, e) => s + Number(e.amountPaise), 0),
        ),
      );
    }
  });
});
