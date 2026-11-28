import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { FinanceService } from '../src/finance/finance.service';
import { Payout } from '../src/finance/entities/payout.entity';
import { Partner } from '../src/partner/entities/partner.entity';
import { STUB_BANK_ACCOUNT_HOLDER_NAME } from '../src/finance/providers/stub-bank-verification.provider';

describe('FinanceService.verifyBankAccount (Task 37)', () => {
  const partnerId = '11111111-1111-4111-8111-111111111111';
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  let partnersStore: Map<string, Partner>;
  let payoutsStore: Payout[];
  let mockPayoutRepo: any;
  let mockPartnerRepo: any;
  let mockBankProvider: any;
  let service: FinanceService;

  beforeEach(() => {
    partnersStore = new Map([
      [
        partnerId,
        {
          id: partnerId,
          userId,
          displayName: STUB_BANK_ACCOUNT_HOLDER_NAME,
          partnerType: 'individual',
          status: 'pending',
          onboardingStep: 'consent',
          onboardingData: {},
        } as Partner,
      ],
    ]);
    payoutsStore = [
      {
        id: 'payout-1',
        partnerId,
        amountPaise: '10000',
        currency: 'INR',
        bankAccountVerified: false,
        status: 'pending',
      } as Payout,
      {
        id: 'payout-2',
        partnerId,
        amountPaise: '20000',
        currency: 'INR',
        bankAccountVerified: false,
        status: 'pending',
      } as Payout,
    ];

    mockPayoutRepo = {
      find: vi.fn(async ({ where }: any) =>
        payoutsStore.filter((p) => p.partnerId === where.partnerId).map((p) => ({ ...p })),
      ),
      save: vi.fn(async (entity: Payout) => {
        const idx = payoutsStore.findIndex((p) => p.id === entity.id);
        if (idx >= 0) payoutsStore[idx] = { ...entity };
        else payoutsStore.push({ ...entity });
        return { ...entity };
      }),
    };

    mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.userId) {
          const found = [...partnersStore.values()].find((p) => p.userId === where.userId);
          return found ? { ...found } : null;
        }
        if (where.id) {
          const found = partnersStore.get(where.id);
          return found ? { ...found } : null;
        }
        return null;
      }),
      save: vi.fn(async (entity: Partner) => {
        partnersStore.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    mockBankProvider = {
      verify: vi.fn(async () => ({
        accountHolderName: STUB_BANK_ACCOUNT_HOLDER_NAME,
        verified: true,
      })),
    };

    service = new FinanceService(
      mockPayoutRepo,
      mockPartnerRepo,
      mockBankProvider,
      { findOne: vi.fn() } as any,
      { find: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      {
        createOrder: vi.fn(),
        verifyWebhookSignature: vi.fn(() => true),
        parseWebhookEvent: vi.fn(),
      } as any,
    );
  });

  it('verifies via stub and sets bank_account_verified on existing payouts', async () => {
    const result = await service.verifyBankAccount(userId, {
      accountNumber: '123456789012',
      ifsc: 'HDFC0001234',
    });

    expect(mockBankProvider.verify).toHaveBeenCalledWith({
      accountNumber: '123456789012',
      ifsc: 'HDFC0001234',
      partnerId,
    });
    expect(result.bankAccountVerified).toBe(true);
    expect(result.updatedPayoutCount).toBe(2);
    expect(payoutsStore.every((p) => p.bankAccountVerified === true)).toBe(true);
    expect(payoutsStore.every((p) => p.status === 'verified')).toBe(true);

    const partner = partnersStore.get(partnerId)!;
    expect(partner.onboardingData.bankAccount).toMatchObject({
      verified: true,
      accountHolderName: STUB_BANK_ACCOUNT_HOLDER_NAME,
      accountNumberLast4: '9012',
      ifsc: 'HDFC0001234',
    });
  });

  it('does not set bank_account_verified when account holder name mismatches partner', async () => {
    partnersStore.set(partnerId, {
      ...partnersStore.get(partnerId)!,
      displayName: 'Someone Else',
    });

    try {
      await service.verifyBankAccount(userId, {
        accountNumber: '123456789012',
        ifsc: 'HDFC0001234',
      });
      expect.unreachable('expected BANK_NAME_MISMATCH');
    } catch (err: any) {
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getResponse().code).toBe('BANK_NAME_MISMATCH');
    }

    expect(payoutsStore.every((p) => p.bankAccountVerified === false)).toBe(true);
    expect(mockPayoutRepo.save).not.toHaveBeenCalled();
  });

  it('does not set bank_account_verified when provider returns verified=false', async () => {
    mockBankProvider.verify.mockResolvedValueOnce({
      accountHolderName: STUB_BANK_ACCOUNT_HOLDER_NAME,
      verified: false,
    });

    try {
      await service.verifyBankAccount(userId, {
        accountNumber: '123456789012',
        ifsc: 'HDFC0001234',
      });
      expect.unreachable('expected BANK_VERIFICATION_FAILED');
    } catch (err: any) {
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getResponse().code).toBe('BANK_VERIFICATION_FAILED');
    }

    expect(payoutsStore.every((p) => p.bankAccountVerified === false)).toBe(true);
  });

  it('allows name match with whitespace/case normalization', async () => {
    partnersStore.set(partnerId, {
      ...partnersStore.get(partnerId)!,
      displayName: '  demo   user ',
    });

    const result = await service.verifyBankAccount(userId, {
      accountNumber: '999988887777',
      ifsc: 'sbin0001111',
    });

    expect(result.bankAccountVerified).toBe(true);
    expect(result.updatedPayoutCount).toBe(2);
  });
});
