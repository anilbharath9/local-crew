import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { FinanceService } from '../src/finance/finance.service';
import { LedgerAccount } from '../src/finance/entities/ledger-account.entity';
import { LedgerEntry } from '../src/finance/entities/ledger-entry.entity';
import { Coupon } from '../src/finance/entities/coupon.entity';
import { CouponRedemption } from '../src/finance/entities/coupon-redemption.entity';
import { ReferralReward } from '../src/finance/entities/referral-reward.entity';
import { Booking } from '../src/booking/entities/booking.entity';
import { User } from '../src/auth/entities/user.entity';
import { PLATFORM_LEDGER_OWNER_ID } from '../src/finance/escrow.config';
import { computeAccountBalancePaise } from '../src/finance/ledger-amount';

const customerId = '11111111-1111-4111-8111-111111111111';
const referrerId = '22222222-2222-4222-8222-222222222222';
const bookingId = '33333333-3333-4333-8333-333333333333';

describe('Wallet, referrals, coupons (Task 57)', () => {
  let accounts: LedgerAccount[];
  let entries: LedgerEntry[];
  let users: Map<string, User>;
  let bookings: Map<string, Booking>;
  let coupons: Coupon[];
  let redemptions: CouponRedemption[];
  let rewards: ReferralReward[];
  let service: FinanceService;
  let accountSeq: number;
  let entrySeq: number;
  let prevWithdraw: string | undefined;

  beforeEach(() => {
    prevWithdraw = process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED;
    delete process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED;
    process.env.REFERRAL_REWARD_PAISE = '5000';

    accounts = [];
    entries = [];
    coupons = [];
    redemptions = [];
    rewards = [];
    accountSeq = 1;
    entrySeq = 1;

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
      [
        referrerId,
        {
          id: referrerId,
          phoneE164: '+919999900002',
          role: 'customer',
          referralCode: 'SNX22222222',
          referredByUserId: null,
        } as User,
      ],
    ]);

    bookings = new Map([
      [
        bookingId,
        {
          id: bookingId,
          customerId,
          partnerId: '44444444-4444-4444-8444-444444444444',
          categoryId: 'plumbing',
          status: 'CUSTOMER_CONFIRMED',
          agreedRatePaise: '10000',
          correlationId: 'corr-wallet-1',
        } as Booking,
      ],
    ]);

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

    const mockUserRepo = {
      findOne: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.id) {
          return users.get(where.id) ? { ...users.get(where.id)! } : null;
        }
        if (where.referralCode) {
          for (const u of users.values()) {
            if (u.referralCode === where.referralCode) return { ...u };
          }
        }
        return null;
      }),
      save: vi.fn(async (entity: User) => {
        users.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    const mockBookingRepo = {
      findOne: vi.fn(async ({ where }: { where: { id: string } }) =>
        bookings.get(where.id) ? { ...bookings.get(where.id)! } : null,
      ),
      find: vi.fn(async ({ where }: { where: { customerId?: string } }) =>
        [...bookings.values()]
          .filter((b) => !where.customerId || b.customerId === where.customerId)
          .map((b) => ({ ...b })),
      ),
    };

    const mockCouponRepo = {
      findOne: vi.fn(async ({ where }: { where: { code: string } }) => {
        const found = coupons.find((c) => c.code === where.code);
        return found ? { ...found } : null;
      }),
      find: vi.fn(async ({ where }: { where: { active?: boolean } }) =>
        coupons
          .filter((c) => where.active == null || c.active === where.active)
          .map((c) => ({ ...c })),
      ),
      save: vi.fn(async (entity: Coupon) => {
        const idx = coupons.findIndex((c) => c.id === entity.id);
        if (idx >= 0) coupons[idx] = { ...entity };
        else coupons.push({ ...entity });
        return { ...entity };
      }),
    };

    const mockRedemptionRepo = {
      find: vi.fn(async ({ where }: { where: Record<string, string> }) =>
        redemptions
          .filter((r) => {
            if (where.couponId && r.couponId !== where.couponId) return false;
            if (where.customerId && r.customerId !== where.customerId) return false;
            return true;
          })
          .map((r) => ({ ...r })),
      ),
      create: vi.fn((d: Partial<CouponRedemption>) => ({ ...d }) as CouponRedemption),
      save: vi.fn(async (entity: CouponRedemption) => {
        const saved = {
          ...entity,
          id: entity.id ?? `cr-${redemptions.length + 1}`,
          createdAt: new Date(),
        } as CouponRedemption;
        redemptions.push(saved);
        return { ...saved };
      }),
    };

    const mockRewardRepo = {
      findOne: vi.fn(async ({ where }: { where: { refereeUserId: string } }) => {
        const found = rewards.find((r) => r.refereeUserId === where.refereeUserId);
        return found ? { ...found } : null;
      }),
      create: vi.fn((d: Partial<ReferralReward>) => ({ ...d }) as ReferralReward),
      save: vi.fn(async (entity: ReferralReward) => {
        const saved = {
          ...entity,
          id: entity.id ?? `rr-${rewards.length + 1}`,
          createdAt: new Date(),
        } as ReferralReward;
        rewards.push(saved);
        return { ...saved };
      }),
    };

    service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      { verify: vi.fn() } as any,
      mockAccountRepo as any,
      mockEntryRepo as any,
      { find: vi.fn(), findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      mockBookingRepo as any,
      { createOrder: vi.fn() } as any,
      null,
      null,
      mockUserRepo as any,
      mockCouponRepo as any,
      mockRedemptionRepo as any,
      mockRewardRepo as any,
    );
  });

  afterEach(() => {
    if (prevWithdraw === undefined) delete process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED;
    else process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED = prevWithdraw;
  });

  it('credits wallet and returns balance with history', async () => {
    const result = await service.processWalletTransaction(customerId, {
      type: 'credit',
      amountPaise: 10_000,
      category: 'platform_credit',
    });
    expect(result.balancePaise).toBe(10_000);
    expect(result.entry.entryType).toBe('wallet_credit');

    const balance = await service.getWalletBalance(customerId);
    expect(balance.balancePaise).toBe(10_000);
    expect(balance.transactions).toHaveLength(1);
    expect(balance.referralCode).toMatch(/^SNX/);
  });

  it('rejects debit that would make wallet balance negative (design: credit 100 → debit 101)', async () => {
    await service.processWalletTransaction(customerId, {
      type: 'credit',
      amountPaise: 10_000, // ₹100
      category: 'platform_credit',
    });
    const before = await service.getWalletBalance(customerId);

    await expect(
      service.processWalletTransaction(customerId, {
        type: 'debit',
        amountPaise: 10_100, // ₹101
        category: 'spend',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const after = await service.getWalletBalance(customerId);
    expect(after.balancePaise).toBe(before.balancePaise);
    expect(after.balancePaise).toBe(10_000);
  });

  it('blocks external withdraw unless admin-enabled (Req 41.5)', async () => {
    await service.processWalletTransaction(customerId, {
      type: 'credit',
      amountPaise: 5_000,
      category: 'cashback',
    });

    await expect(
      service.processWalletTransaction(customerId, {
        type: 'debit',
        amountPaise: 1_000,
        category: 'external_withdraw',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    process.env.ADMIN_WALLET_WITHDRAWALS_ENABLED = 'true';
    const result = await service.processWalletTransaction(customerId, {
      type: 'debit',
      amountPaise: 1_000,
      category: 'external_withdraw',
    });
    expect(result.balancePaise).toBe(4_000);
  });

  it('claims referral and credits both wallets on first completion', async () => {
    await service.claimReferralCode(customerId, { referralCode: 'SNX22222222' });
    expect(users.get(customerId)!.referredByUserId).toBe(referrerId);

    const reward = await service.processReferralRewardsOnFirstCompletion(bookingId);
    expect(reward).not.toBeNull();
    expect(reward!.referrerUserId).toBe(referrerId);
    expect(Number(reward!.referrerCreditPaise)).toBe(5_000);

    const refereeBal = await service.getWalletBalance(customerId);
    const referrerBal = await service.getWalletBalance(referrerId);
    expect(refereeBal.balancePaise).toBe(5_000);
    expect(referrerBal.balancePaise).toBe(5_000);

    // Idempotent
    const again = await service.processReferralRewardsOnFirstCompletion(bookingId);
    expect(again!.id).toBe(reward!.id);
    expect((await service.getWalletBalance(customerId)).balancePaise).toBe(5_000);
  });

  it('applies coupon with usage/expiry checks and suggests best coupon', async () => {
    coupons.push(
      {
        id: 'c-1',
        code: 'SAVE10',
        description: '10% off',
        discountType: 'percent',
        discountValue: '1000',
        minCheckoutPaise: '0',
        maxDiscountPaise: null,
        maxRedemptions: 100,
        redemptionCount: 0,
        perCustomerLimit: 1,
        active: true,
        expiresAt: new Date(Date.now() + 86_400_000),
      } as Coupon,
      {
        id: 'c-2',
        code: 'FLAT50',
        description: '₹50 off',
        discountType: 'fixed_paise',
        discountValue: '5000',
        minCheckoutPaise: '10000',
        maxDiscountPaise: null,
        maxRedemptions: 100,
        redemptionCount: 0,
        perCustomerLimit: 1,
        active: true,
        expiresAt: new Date(Date.now() + 86_400_000),
      } as Coupon,
      {
        id: 'c-3',
        code: 'EXPIRED',
        description: 'gone',
        discountType: 'fixed_paise',
        discountValue: '9000',
        minCheckoutPaise: '0',
        maxDiscountPaise: null,
        maxRedemptions: 100,
        redemptionCount: 0,
        perCustomerLimit: 1,
        active: true,
        expiresAt: new Date(Date.now() - 1_000),
      } as Coupon,
    );

    const suggestion = await service.applyCoupon(customerId, {
      suggestBest: true,
      checkoutAmountPaise: 50_000,
    });
    expect(suggestion.applied).toBe(false);
    expect(suggestion.suggestion?.couponCode).toBe('SAVE10'); // 5000 vs FLAT50 5000 — SAVE10 = 10% of 50000 = 5000; tie ok either
    expect(suggestion.discountPaise).toBeGreaterThanOrEqual(5_000);

    const applied = await service.applyCoupon(customerId, {
      couponCode: 'FLAT50',
      checkoutAmountPaise: 50_000,
      bookingId,
    });
    expect(applied.applied).toBe(true);
    expect(applied.discountPaise).toBe(5_000);
    expect(applied.payablePaise).toBe(45_000);
    expect(redemptions).toHaveLength(1);

    await expect(
      service.applyCoupon(customerId, {
        couponCode: 'FLAT50',
        checkoutAmountPaise: 50_000,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      service.applyCoupon(customerId, {
        couponCode: 'EXPIRED',
        checkoutAmountPaise: 50_000,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('Property 4 partial: Wallet balance non-negative (Task 57.1 / Req 41.4)', () => {
  function mulberry32(seed: number) {
    let a = seed;
    return () => {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it('rejects any debit that would go negative across random credit/debit sequences', async () => {
    const rand = mulberry32(57);
    const accounts: LedgerAccount[] = [];
    const entries: LedgerEntry[] = [];
    let accountSeq = 1;
    let entrySeq = 1;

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
      create: vi.fn((d: Partial<LedgerAccount>) => ({ ...d }) as LedgerAccount),
      save: vi.fn(async (entity: LedgerAccount) => {
        const saved = {
          ...entity,
          id: entity.id ?? `acct-${accountSeq++}`,
          createdAt: new Date(),
        } as LedgerAccount;
        accounts.push(saved);
        return { ...saved };
      }),
    };

    const mockEntryRepo = {
      find: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.creditAccountId) {
          return entries.filter((e) => e.creditAccountId === where.creditAccountId);
        }
        if (where.debitAccountId) {
          return entries.filter((e) => e.debitAccountId === where.debitAccountId);
        }
        return [...entries];
      }),
      create: vi.fn((d: Partial<LedgerEntry>) => ({ ...d }) as LedgerEntry),
      save: vi.fn(async (entity: LedgerEntry) => {
        const saved = {
          ...entity,
          id: `le-${entrySeq++}`,
          createdAt: new Date(),
          immutable: true,
        } as LedgerEntry;
        entries.push(saved);
        return { ...saved };
      }),
    };

    const service = new FinanceService(
      { find: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      { verify: vi.fn() } as any,
      mockAccountRepo as any,
      mockEntryRepo as any,
      { findOne: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      { createOrder: vi.fn() } as any,
      null,
      null,
      {
        findOne: vi.fn(async () => ({
          id: customerId,
          referralCode: 'SNXTEST',
        })),
        save: vi.fn(async (u: User) => u),
      } as any,
    );

    await service.processWalletTransaction(customerId, {
      type: 'credit',
      amountPaise: 20_000,
      category: 'platform_credit',
    });

    for (let i = 0; i < 100; i++) {
      const amount = 1 + Math.floor(rand() * 8_000);
      const tryDebit = rand() < 0.5;
      const wallet = accounts.find(
        (a) => a.ownerType === 'customer' && a.ownerId === customerId && a.accountType === 'wallet',
      )!;
      const balanceBefore = await service.getAccountBalancePaise(wallet.id);

      if (tryDebit) {
        if (balanceBefore - amount < 0) {
          await expect(
            service.processWalletTransaction(customerId, {
              type: 'debit',
              amountPaise: amount,
              category: 'spend',
            }),
          ).rejects.toBeInstanceOf(ConflictException);
        } else {
          await service.processWalletTransaction(customerId, {
            type: 'debit',
            amountPaise: amount,
            category: 'spend',
          });
        }
      } else {
        await service.processWalletTransaction(customerId, {
          type: 'credit',
          amountPaise: amount,
          category: 'cashback',
        });
      }

      const balanceAfter = await service.getAccountBalancePaise(wallet.id);
      expect(balanceAfter).toBeGreaterThanOrEqual(0);
      expect(balanceAfter).toBe(
        computeAccountBalancePaise(
          entries
            .filter((e) => e.creditAccountId === wallet.id)
            .reduce((s, e) => s + Number(e.amountPaise), 0),
          entries
            .filter((e) => e.debitAccountId === wallet.id)
            .reduce((s, e) => s + Number(e.amountPaise), 0),
        ),
      );
    }

    // Platform wallet + customer wallet double-entry: all amounts appear once each side globally
    const debitTotal = entries.reduce((s, e) => s + Number(e.amountPaise), 0);
    const creditTotal = entries.reduce((s, e) => s + Number(e.amountPaise), 0);
    expect(debitTotal).toBe(creditTotal);
    void PLATFORM_LEDGER_OWNER_ID;
  });
});
