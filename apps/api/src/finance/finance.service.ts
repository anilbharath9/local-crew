import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Partner } from '../partner/entities/partner.entity';
import { Booking } from '../booking/entities/booking.entity';
import { RecurringBookingPlan } from '../booking/entities/recurring-booking-plan.entity';
import { User } from '../auth/entities/user.entity';
import { Payout } from './entities/payout.entity';
import {
  LedgerAccount,
  LedgerAccountType,
  LedgerOwnerType,
} from './entities/ledger-account.entity';
import {
  LedgerEntry,
  LedgerEntryType,
} from './entities/ledger-entry.entity';
import { PaymentIntent } from './entities/payment-intent.entity';
import { Coupon } from './entities/coupon.entity';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import { ReferralReward } from './entities/referral-reward.entity';
import {
  getEscrowDisputeWindowMs,
  getPlatformFeeBps,
  getTaxOnFeeBps,
  isInAppPaymentsEnabled,
  PLATFORM_LEDGER_OWNER_ID,
  splitEscrowSettlement,
} from './escrow.config';
import {
  generateReferralCode,
  getReferralRewardPaise,
  isWalletExternalWithdrawEnabled,
} from './wallet.config';
import {
  BANK_VERIFICATION_PROVIDER,
  BankVerificationProvider,
  PennyDropResult,
} from './providers/bank-verification.provider.interface';
import {
  PAYMENT_GATEWAY,
  PaymentGateway,
} from './providers/payment-gateway.provider.interface';
import {
  MANDATE_PROVIDER,
  MandateProvider,
} from './providers/mandate-provider.interface';
import { VerifyBankAccountDto } from './dto/verify-bank-account.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { CancelMandateDto } from './dto/cancel-mandate.dto';
import {
  DeclaredPaymentMethod,
  DeclarePaymentDto,
} from './dto/declare-payment.dto';
import { WalletTransactionDto } from './dto/wallet-transaction.dto';
import { ApplyCouponDto } from './dto/apply-coupon.dto';
import { ClaimReferralDto } from './dto/claim-referral.dto';
import { InvalidAmountPaiseError } from './errors/invalid-amount-paise.error';
import {
  assertPositiveIntegerPaise,
  computeAccountBalancePaise,
} from './ledger-amount';

/** Offline methods must use partner-declared payment (Task 55), never this gateway path. */
const OFFLINE_PAYMENT_METHODS = new Set(['cash', 'upi_offline', 'card_offline']);

/** Self-reported ledger description — never treated as gateway reconciliation (Req 40.5). */
export const DECLARED_PAID_LEDGER_DESCRIPTION = 'declared_paid_self_reported';

export interface PartnerEarningsSummary {
  partnerId: string;
  gross_service_value_paise: number;
  platform_fees_paise: number;
  taxes_paise: number;
  refunds_paise: number;
  net_settlement_paise: number;
  /** Explicit labels so clients never confuse declared cash with gateway confirmation. */
  payment_label_legend: {
    declared_paid: 'self-reported; not independently reconciled';
    payment_confirmed_by_gateway: 'gateway-verified';
  };
}

export interface BookingPaymentStatus {
  bookingId: string;
  paymentStatus: 'unpaid' | 'declared_paid' | 'payment_confirmed_by_gateway';
  confirmationLabel: 'declared_paid' | 'payment_confirmed_by_gateway' | null;
  paymentMethod: string | null;
  /** Human-readable; never claims declared cash is gateway-confirmed (Req 40.5). */
  displayLabel: string;
  amountPaise: number | null;
  reconciledIndependently: false | true;
}

export interface InvoiceLineItem {
  description: string;
  entryType: string;
  amountPaise: number;
}

/** Structured invoice payload for on-device PDF generation (Req 20.6, 40.5). */
export interface Invoice {
  invoiceNumber: string;
  bookingId: string;
  issuedAt: string;
  currency: 'INR';
  job: {
    status: string;
    categoryId: string;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    actualStart: string | null;
    actualEnd: string | null;
    agreedRatePaise: number;
    agreedTerms: Record<string, unknown>;
  };
  customer: {
    id: string;
    snapshot: Record<string, unknown>;
  };
  partner: {
    id: string;
    snapshot: Record<string, unknown>;
  };
  lineItems: InvoiceLineItem[];
  totals: {
    subtotalPaise: number;
    platformFeesPaise: number;
    taxesPaise: number;
    refundsPaise: number;
    totalPaise: number;
  };
  payment: {
    label: 'declared_paid' | 'payment_confirmed_by_gateway' | 'unpaid';
    displayLabel: string;
    paymentMethod: string | null;
    /** Always false for declared_paid (Req 40.5). */
    reconciledIndependently: boolean;
    amountPaise: number | null;
  };
}

/** Booking statuses eligible for invoice / receipt PDF data (Req 20.6). */
const INVOICE_ELIGIBLE_STATUSES = new Set([
  'SERVICE_MARKED_COMPLETE',
  'CUSTOMER_CONFIRMED',
  'CLOSED',
  'DISPUTED',
  'REFUND_PENDING',
]);

/** Stable unique invoice number derived from booking id + create date (Req 20.6). */
export function buildInvoiceNumber(bookingId: string, createdAt?: Date | null): string {
  const compact = bookingId.replace(/-/g, '').slice(0, 12).toUpperCase();
  const d = createdAt ? new Date(createdAt) : new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `INV-${y}${m}${day}-${compact}`;
}

function normalizePersonName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function namesMatch(a: string, b: string): boolean {
  return normalizePersonName(a) === normalizePersonName(b);
}

export interface CreateLedgerEntryInput {
  debitAccountId: string;
  creditAccountId: string;
  amountPaise: number;
  currency?: string;
  entryType: LedgerEntryType;
  bookingId?: string | null;
  correlationId: string;
  description?: string | null;
}

@Injectable()
export class FinanceService {
  constructor(
    @InjectRepository(Payout)
    private readonly payoutRepository: Repository<Payout>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @Inject(BANK_VERIFICATION_PROVIDER)
    private readonly bankVerificationProvider: BankVerificationProvider,
    @InjectRepository(LedgerAccount)
    private readonly ledgerAccountRepository: Repository<LedgerAccount>,
    @InjectRepository(LedgerEntry)
    private readonly ledgerEntryRepository: Repository<LedgerEntry>,
    @InjectRepository(PaymentIntent)
    private readonly paymentIntentRepository: Repository<PaymentIntent>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: PaymentGateway,
    @Optional()
    @InjectRepository(RecurringBookingPlan)
    private readonly recurringPlanRepository: Repository<RecurringBookingPlan> | null = null,
    @Optional()
    @Inject(MANDATE_PROVIDER)
    private readonly mandateProvider: MandateProvider | null = null,
    @Optional()
    @InjectRepository(User)
    private readonly userRepository: Repository<User> | null = null,
    @Optional()
    @InjectRepository(Coupon)
    private readonly couponRepository: Repository<Coupon> | null = null,
    @Optional()
    @InjectRepository(CouponRedemption)
    private readonly couponRedemptionRepository: Repository<CouponRedemption> | null = null,
    @Optional()
    @InjectRepository(ReferralReward)
    private readonly referralRewardRepository: Repository<ReferralReward> | null = null,
  ) {}

  /**
   * Penny-drop bank verification (Req 20.5).
   * Sets `payouts.bank_account_verified = true` only after a successful name match.
   */
  async verifyBankAccount(
    userId: string,
    dto: VerifyBankAccountDto,
  ): Promise<{
    result: PennyDropResult;
    updatedPayoutCount: number;
    bankAccountVerified: boolean;
  }> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    const result = await this.bankVerificationProvider.verify({
      accountNumber: dto.accountNumber.trim(),
      ifsc: dto.ifsc.trim().toUpperCase(),
      partnerId: partner.id,
    });

    if (!result.verified) {
      throw new ConflictException({
        code: 'BANK_VERIFICATION_FAILED',
        message: 'Penny-drop bank account verification failed',
        correlationId: crypto.randomUUID(),
      });
    }

    if (!namesMatch(result.accountHolderName, partner.displayName)) {
      throw new ConflictException({
        code: 'BANK_NAME_MISMATCH',
        message:
          'Bank account holder name does not match registered partner identity',
        correlationId: crypto.randomUUID(),
      });
    }

    // Persist verification on partner for later payout creation (Task 51+).
    partner.onboardingData = {
      ...(partner.onboardingData ?? {}),
      bankAccount: {
        verified: true,
        accountHolderName: result.accountHolderName,
        accountNumberLast4: dto.accountNumber.slice(-4),
        ifsc: dto.ifsc.trim().toUpperCase(),
        verifiedAt: new Date().toISOString(),
      },
    };
    await this.partnerRepository.save(partner);

    // Set bank_account_verified on existing payouts only after successful match (Req 20.5).
    const payouts = await this.payoutRepository.find({
      where: { partnerId: partner.id },
    });
    let updatedPayoutCount = 0;
    for (const payout of payouts) {
      if (!payout.bankAccountVerified) {
        payout.bankAccountVerified = true;
        if (payout.status === 'pending') {
          payout.status = 'verified';
        }
        await this.payoutRepository.save(payout);
        updatedPayoutCount += 1;
      }
    }

    return {
      result,
      updatedPayoutCount,
      bankAccountVerified: true,
    };
  }

  /**
   * Append-only double-entry ledger write (Req 20.3, 20.4, 39.3).
   * Rejects non-integer / non-positive `amountPaise`. Wallet debits that would
   * drive balance below zero are rejected before insert (Property 4 / Req 41.4).
   */
  async createLedgerEntry(input: CreateLedgerEntryInput): Promise<LedgerEntry> {
    let amountPaise: number;
    try {
      amountPaise = assertPositiveIntegerPaise(input.amountPaise);
    } catch (err) {
      if (err instanceof InvalidAmountPaiseError) {
        throw new BadRequestException({
          code: err.code,
          message: err.message,
          correlationId: input.correlationId || crypto.randomUUID(),
        });
      }
      throw err;
    }

    if (input.debitAccountId === input.creditAccountId) {
      throw new BadRequestException({
        code: 'INVALID_LEDGER_ACCOUNTS',
        message: 'debitAccountId and creditAccountId must be different',
        correlationId: input.correlationId || crypto.randomUUID(),
      });
    }

    const [debitAccount, creditAccount] = await Promise.all([
      this.ledgerAccountRepository.findOne({ where: { id: input.debitAccountId } }),
      this.ledgerAccountRepository.findOne({ where: { id: input.creditAccountId } }),
    ]);

    if (!debitAccount || !creditAccount) {
      throw new NotFoundException({
        code: 'LEDGER_ACCOUNT_NOT_FOUND',
        message: 'One or both ledger accounts were not found',
        correlationId: input.correlationId || crypto.randomUUID(),
        details: {
          debitAccountId: input.debitAccountId,
          creditAccountId: input.creditAccountId,
        },
      });
    }

    // Customer wallet non-negative guard (Req 41.4). Platform funding wallets
    // may be debited when issuing credits and are not customer spend balances.
    if (
      debitAccount.accountType === 'wallet' &&
      debitAccount.ownerType === 'customer'
    ) {
      const balance = await this.getAccountBalancePaise(debitAccount.id);
      if (balance - amountPaise < 0) {
        throw new ConflictException({
          code: 'WALLET_INSUFFICIENT_BALANCE',
          message: 'Wallet debit would result in a negative balance',
          correlationId: input.correlationId || crypto.randomUUID(),
          details: { balancePaise: balance, amountPaise },
        });
      }
    }

    const entry = this.ledgerEntryRepository.create({
      debitAccountId: debitAccount.id,
      creditAccountId: creditAccount.id,
      amountPaise: String(amountPaise),
      currency: input.currency ?? 'INR',
      entryType: input.entryType,
      bookingId: input.bookingId ?? null,
      correlationId: input.correlationId,
      description: input.description ?? null,
      immutable: true,
    });

    return this.ledgerEntryRepository.save(entry);
  }

  /**
   * Credits − debits for an account (wallet/liability convention).
   */
  async getAccountBalancePaise(accountId: string): Promise<number> {
    const [credits, debits] = await Promise.all([
      this.ledgerEntryRepository.find({ where: { creditAccountId: accountId } }),
      this.ledgerEntryRepository.find({ where: { debitAccountId: accountId } }),
    ]);
    const creditSum = credits.reduce((sum, e) => sum + Number(e.amountPaise), 0);
    const debitSum = debits.reduce((sum, e) => sum + Number(e.amountPaise), 0);
    return computeAccountBalancePaise(creditSum, debitSum);
  }

  /**
   * Create an in-app gateway payment intent (Req 40.1, 63.3).
   * Cash/offline methods are rejected — use partner declare (Task 55 / Req 40.5).
   */
  async createPayment(
    customerId: string,
    dto: CreatePaymentDto,
  ): Promise<PaymentIntent> {
    if (dto.idempotencyKey) {
      const existing = await this.paymentIntentRepository.findOne({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) {
        if (
          existing.bookingId === dto.bookingId &&
          existing.customerId === customerId
        ) {
          return existing;
        }
        throw new ConflictException({
          code: 'DUPLICATE_REQUEST',
          message: 'Idempotency key reused with a different payment payload',
          correlationId: crypto.randomUUID(),
        });
      }
    }

    const booking = await this.bookingRepository.findOne({
      where: { id: dto.bookingId },
    });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${dto.bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (booking.customerId !== customerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the booking customer can create an in-app payment',
        correlationId: crypto.randomUUID(),
      });
    }

    let amountPaise: number;
    try {
      amountPaise = assertPositiveIntegerPaise(
        dto.amountPaise ?? Number(booking.agreedRatePaise),
      );
    } catch (err) {
      if (err instanceof InvalidAmountPaiseError) {
        throw new BadRequestException({
          code: err.code,
          message: err.message,
          correlationId: crypto.randomUUID(),
        });
      }
      throw err;
    }

    const order = await this.paymentGateway.createOrder({
      bookingId: booking.id,
      customerId,
      amountPaise,
      currency: 'INR',
      idempotencyKey: dto.idempotencyKey ?? null,
    });

    const status = order.autoCaptured ? 'captured' : 'created';
    const intent = this.paymentIntentRepository.create({
      bookingId: booking.id,
      customerId,
      amountPaise: String(amountPaise),
      currency: 'INR',
      gateway: 'stub',
      gatewayOrderId: order.gatewayOrderId,
      status,
      escrowHeld: false,
      paymentMethod: 'gateway',
      confirmationLabel:
        status === 'captured' ? 'payment_confirmed_by_gateway' : null,
      idempotencyKey: dto.idempotencyKey ?? null,
    });

    return this.paymentIntentRepository.save(intent);
  }

  /**
   * Process gateway webhook idempotently by `gateway_order_id` (Req 40.2).
   * Retries must not double-transition or double-credit.
   */
  async processPaymentWebhook(
    payload: Record<string, unknown>,
    signature: string | undefined,
  ): Promise<{ intent: PaymentIntent; duplicate: boolean }> {
    if (!this.paymentGateway.verifyWebhookSignature(payload, signature)) {
      throw new UnauthorizedException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Payment webhook signature verification failed',
        correlationId: crypto.randomUUID(),
      });
    }

    let event;
    try {
      event = this.paymentGateway.parseWebhookEvent(payload);
    } catch {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_PAYLOAD',
        message: 'Webhook payload missing gateway_order_id or event type',
        correlationId: crypto.randomUUID(),
      });
    }

    const intent = await this.paymentIntentRepository.findOne({
      where: { gatewayOrderId: event.gatewayOrderId },
    });
    if (!intent) {
      throw new NotFoundException({
        code: 'PAYMENT_INTENT_NOT_FOUND',
        message: `No payment_intent for gateway_order_id '${event.gatewayOrderId}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    // Idempotent: already terminal for this event
    if (event.eventType === 'payment.captured' && intent.status === 'captured') {
      return { intent, duplicate: true };
    }
    if (event.eventType === 'payment.failed' && intent.status === 'failed') {
      return { intent, duplicate: true };
    }
    if (
      event.eventType === 'payment.authorized' &&
      (intent.status === 'authorized' || intent.status === 'captured')
    ) {
      return { intent, duplicate: true };
    }

    if (event.eventType === 'payment.captured') {
      intent.status = 'captured';
      intent.paymentMethod = 'gateway';
      intent.confirmationLabel = 'payment_confirmed_by_gateway';
    } else if (event.eventType === 'payment.failed') {
      intent.status = 'failed';
    } else if (event.eventType === 'payment.authorized') {
      intent.status = 'authorized';
    }

    const saved = await this.paymentIntentRepository.save(intent);
    return { intent: saved, duplicate: false };
  }

  /** Guard helper for callers that might accidentally pass offline methods into gateway APIs. */
  assertNotOfflinePaymentMethod(method: string | undefined | null): void {
    if (method && OFFLINE_PAYMENT_METHODS.has(method)) {
      throw new BadRequestException({
        code: 'OFFLINE_PAYMENT_NOT_ALLOWED',
        message:
          'Cash/offline payments must be partner-declared via payments/declare, not the gateway',
        correlationId: crypto.randomUUID(),
      });
    }
  }

  /**
   * On CONFIRMED: lock gateway payment intents in escrow when in-app payments enabled (Req 40.4).
   */
  async holdEscrowForBooking(bookingId: string): Promise<PaymentIntent[]> {
    if (!isInAppPaymentsEnabled()) {
      return [];
    }

    const intents = await this.paymentIntentRepository.find({
      where: { bookingId },
    });
    const held: PaymentIntent[] = [];
    for (const intent of intents) {
      if (intent.paymentMethod === 'cash' || intent.paymentMethod === 'upi_offline' || intent.paymentMethod === 'card_offline') {
        continue;
      }
      if (intent.confirmationLabel === 'declared_paid') {
        continue;
      }
      if (intent.escrowReleasedAt) {
        continue;
      }
      intent.escrowHeld = true;
      held.push(await this.paymentIntentRepository.save(intent));
    }
    return held;
  }

  /**
   * After SERVICE_MARKED_COMPLETE: start dispute window countdown for auto-release.
   */
  async scheduleEscrowAutoRelease(
    bookingId: string,
    now: Date = new Date(),
  ): Promise<PaymentIntent[]> {
    if (!isInAppPaymentsEnabled()) {
      return [];
    }

    const dueAt = new Date(now.getTime() + getEscrowDisputeWindowMs());
    const intents = await this.paymentIntentRepository.find({
      where: { bookingId, escrowHeld: true },
    });
    const updated: PaymentIntent[] = [];
    for (const intent of intents) {
      if (intent.escrowReleasedAt) continue;
      intent.escrowReleaseDueAt = dueAt;
      updated.push(await this.paymentIntentRepository.save(intent));
    }
    return updated;
  }

  /**
   * Release escrow to partner (net) + platform fee + tax ledger entries (Req 40.4).
   * Idempotent: already-released intents are skipped.
   */
  async releaseEscrowForBooking(
    bookingId: string,
    opts: { reason?: string; now?: Date } = {},
  ): Promise<{ intents: PaymentIntent[]; entries: LedgerEntry[] }> {
    const now = opts.now ?? new Date();
    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (booking.status === 'DISPUTED' || booking.status === 'REFUND_PENDING') {
      return { intents: [], entries: [] };
    }

    const intents = await this.paymentIntentRepository.find({
      where: { bookingId, escrowHeld: true },
    });

    const released: PaymentIntent[] = [];
    const entries: LedgerEntry[] = [];
    const correlationId = booking.correlationId || crypto.randomUUID();

    for (const intent of intents) {
      if (intent.escrowReleasedAt) continue;
      if (intent.confirmationLabel === 'declared_paid') continue;

      const gross = Number(intent.amountPaise);
      const split = splitEscrowSettlement(
        gross,
        getPlatformFeeBps(),
        getTaxOnFeeBps(),
      );

      const escrowAccount = await this.getOrCreateLedgerAccount(
        'platform',
        PLATFORM_LEDGER_OWNER_ID,
        'escrow',
      );
      const earningsAccount = await this.getOrCreateLedgerAccount(
        'partner',
        booking.partnerId,
        'earnings',
      );
      const feeAccount = await this.getOrCreateLedgerAccount(
        'platform',
        PLATFORM_LEDGER_OWNER_ID,
        'platform_fee',
      );
      const taxAccount = await this.getOrCreateLedgerAccount(
        'platform',
        PLATFORM_LEDGER_OWNER_ID,
        'tax',
      );

      if (split.netPaise > 0) {
        entries.push(
          await this.createLedgerEntry({
            debitAccountId: escrowAccount.id,
            creditAccountId: earningsAccount.id,
            amountPaise: split.netPaise,
            entryType: 'job_payment',
            bookingId,
            correlationId,
            description: opts.reason ?? 'escrow_release_partner_net',
          }),
        );
      }
      if (split.feePaise > 0) {
        entries.push(
          await this.createLedgerEntry({
            debitAccountId: escrowAccount.id,
            creditAccountId: feeAccount.id,
            amountPaise: split.feePaise,
            entryType: 'platform_fee',
            bookingId,
            correlationId,
            description: opts.reason ?? 'escrow_release_platform_fee',
          }),
        );
      }
      if (split.taxPaise > 0) {
        entries.push(
          await this.createLedgerEntry({
            debitAccountId: escrowAccount.id,
            creditAccountId: taxAccount.id,
            amountPaise: split.taxPaise,
            entryType: 'tax',
            bookingId,
            correlationId,
            description: opts.reason ?? 'escrow_release_tax',
          }),
        );
      }

      intent.escrowHeld = false;
      intent.escrowReleasedAt = now;
      released.push(await this.paymentIntentRepository.save(intent));
    }

    return { intents: released, entries };
  }

  /**
   * Auto-release held escrows past dispute window when booking is not disputed (Req 40.4).
   */
  async autoReleaseExpiredEscrows(now: Date = new Date()): Promise<number> {
    const held = await this.paymentIntentRepository.find({
      where: { escrowHeld: true },
    });
    const candidates = held.filter(
      (pi) =>
        !pi.escrowReleasedAt &&
        pi.escrowReleaseDueAt != null &&
        new Date(pi.escrowReleaseDueAt).getTime() < now.getTime(),
    );

    const bookingIds = [...new Set(candidates.map((c) => c.bookingId))];
    let releasedCount = 0;
    for (const bookingId of bookingIds) {
      const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
      if (!booking) continue;
      if (
        booking.status === 'DISPUTED' ||
        booking.status === 'REFUND_PENDING' ||
        booking.status === 'CANCELLED_BY_CUSTOMER' ||
        booking.status === 'CANCELLED_BY_PARTNER'
      ) {
        continue;
      }
      const result = await this.releaseEscrowForBooking(bookingId, {
        reason: 'escrow_auto_release_dispute_window',
        now,
      });
      releasedCount += result.intents.length;
    }
    return releasedCount;
  }

  async getOrCreateLedgerAccount(
    ownerType: LedgerOwnerType,
    ownerId: string,
    accountType: LedgerAccountType,
  ): Promise<LedgerAccount> {
    const existing = await this.ledgerAccountRepository.findOne({
      where: { ownerType, ownerId, accountType },
    });
    if (existing) return existing;

    return this.ledgerAccountRepository.save(
      this.ledgerAccountRepository.create({
        ownerType,
        ownerId,
        accountType,
        currency: 'INR',
      }),
    );
  }

  /**
   * Partner earnings dashboard totals from immutable ledger_entries (Req 20.1, 20.2).
   */
  async getPartnerEarnings(userId: string): Promise<PartnerEarningsSummary> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    const bookings = await this.bookingRepository.find({
      where: { partnerId: partner.id },
      select: { id: true },
    });
    const bookingIds = new Set(bookings.map((b) => b.id));

    const earningsAccount = await this.ledgerAccountRepository.findOne({
      where: {
        ownerType: 'partner',
        ownerId: partner.id,
        accountType: 'earnings',
      },
    });

    let jobPaymentPaise = 0;
    let platformFeesPaise = 0;
    let taxesPaise = 0;
    let refundsPaise = 0;

    if (bookingIds.size > 0) {
      const entries = await this.ledgerEntryRepository.find({
        where: { bookingId: In([...bookingIds]) },
      });
      for (const entry of entries) {
        const amount = Number(entry.amountPaise);
        if (entry.entryType === 'job_payment') {
          jobPaymentPaise += amount;
        } else if (entry.entryType === 'platform_fee') {
          platformFeesPaise += amount;
        } else if (entry.entryType === 'tax') {
          taxesPaise += amount;
        } else if (entry.entryType === 'refund') {
          refundsPaise += amount;
        }
      }
    }

    // Prefer live earnings-account balance when present (credits − debits).
    let netSettlementPaise = jobPaymentPaise - refundsPaise;
    if (earningsAccount) {
      netSettlementPaise = await this.getAccountBalancePaise(earningsAccount.id);
    }

    const grossServiceValuePaise =
      jobPaymentPaise + platformFeesPaise + taxesPaise;

    return {
      partnerId: partner.id,
      gross_service_value_paise: grossServiceValuePaise,
      platform_fees_paise: platformFeesPaise,
      taxes_paise: taxesPaise,
      refunds_paise: refundsPaise,
      net_settlement_paise: netSettlementPaise,
      payment_label_legend: {
        declared_paid: 'self-reported; not independently reconciled',
        payment_confirmed_by_gateway: 'gateway-verified',
      },
    };
  }

  /**
   * Partner declares cash/offline collection for a booking (Req 20.1, 20.2, 40.5).
   * Writes payment_intent with `declared_paid` and a self-reported ledger row.
   * Never sets gateway confirmation or escrow hold/release.
   */
  async recordDeclaredPayment(
    partnerUserId: string,
    bookingId: string,
    dto: DeclarePaymentDto,
  ): Promise<{
    intent: PaymentIntent;
    ledgerEntry: LedgerEntry;
    paymentStatus: BookingPaymentStatus;
  }> {
    if (!OFFLINE_PAYMENT_METHODS.has(dto.paymentMethod)) {
      throw new BadRequestException({
        code: 'INVALID_DECLARED_PAYMENT_METHOD',
        message: 'paymentMethod must be cash, upi_offline, or card_offline',
        correlationId: crypto.randomUUID(),
      });
    }

    const partner = await this.partnerRepository.findOne({
      where: { userId: partnerUserId },
    });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (booking.partnerId !== partner.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the assigned partner may declare payment for this booking',
        correlationId: booking.correlationId,
      });
    }

    const existingIntents = await this.paymentIntentRepository.find({
      where: { bookingId },
    });

    const alreadyDeclared = existingIntents.find(
      (i) =>
        i.confirmationLabel === 'declared_paid' &&
        (i.status === 'captured' || i.status === 'authorized'),
    );
    if (alreadyDeclared) {
      throw new ConflictException({
        code: 'DUPLICATE_DECLARED_PAYMENT',
        message:
          'Payment already declared for this booking; use an offsetting correction ledger entry before re-declaring',
        correlationId: booking.correlationId,
        details: { paymentIntentId: alreadyDeclared.id },
      });
    }

    const gatewayConfirmed = existingIntents.find(
      (i) =>
        i.confirmationLabel === 'payment_confirmed_by_gateway' &&
        i.status === 'captured',
    );
    if (gatewayConfirmed) {
      throw new ConflictException({
        code: 'GATEWAY_PAYMENT_ALREADY_CONFIRMED',
        message:
          'Booking already has a gateway-confirmed payment; cannot declare offline payment',
        correlationId: booking.correlationId,
        details: { paymentIntentId: gatewayConfirmed.id },
      });
    }

    let amountPaise: number;
    try {
      amountPaise = assertPositiveIntegerPaise(
        dto.amountPaise ?? Number(booking.agreedRatePaise),
      );
    } catch (err) {
      if (err instanceof InvalidAmountPaiseError) {
        throw new BadRequestException({
          code: err.code,
          message: err.message,
          correlationId: booking.correlationId,
        });
      }
      throw err;
    }

    const method = dto.paymentMethod as DeclaredPaymentMethod;
    const intent = await this.paymentIntentRepository.save(
      this.paymentIntentRepository.create({
        bookingId: booking.id,
        customerId: booking.customerId,
        amountPaise: String(amountPaise),
        currency: 'INR',
        gateway: 'stub',
        gatewayOrderId: null,
        status: 'captured',
        escrowHeld: false,
        escrowReleaseDueAt: null,
        escrowReleasedAt: null,
        paymentMethod: method,
        confirmationLabel: 'declared_paid',
        idempotencyKey: null,
      }),
    );

    const declaredCashAccount = await this.getOrCreateLedgerAccount(
      'platform',
      PLATFORM_LEDGER_OWNER_ID,
      'declared_cash',
    );
    const earningsAccount = await this.getOrCreateLedgerAccount(
      'partner',
      partner.id,
      'earnings',
    );

    const noteSuffix = dto.note?.trim() ? `; note=${dto.note.trim()}` : '';
    const ledgerEntry = await this.createLedgerEntry({
      debitAccountId: declaredCashAccount.id,
      creditAccountId: earningsAccount.id,
      amountPaise,
      entryType: 'job_payment',
      bookingId: booking.id,
      correlationId: booking.correlationId || crypto.randomUUID(),
      description: `${DECLARED_PAID_LEDGER_DESCRIPTION}; method=${method}${noteSuffix}`,
    });

    const paymentStatus = this.toBookingPaymentStatus(intent);
    return { intent, ledgerEntry, paymentStatus };
  }

  /**
   * Structured invoice JSON for on-device PDF generation (Req 20.6, 40.5).
   * Cash/offline payments use declared-paid wording — never gateway-confirmed.
   */
  async getBookingInvoice(bookingId: string): Promise<Invoice> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (!INVOICE_ELIGIBLE_STATUSES.has(booking.status)) {
      throw new ConflictException({
        code: 'INVOICE_NOT_ELIGIBLE',
        message:
          'Invoice is available only after the job is marked complete (or later terminal states)',
        correlationId: booking.correlationId,
        details: { status: booking.status },
      });
    }

    const payment = await this.getBookingPaymentStatus(bookingId);
    const ledgerRows = await this.ledgerEntryRepository.find({
      where: { bookingId },
    });

    const lineItems: InvoiceLineItem[] = [];
    let platformFeesPaise = 0;
    let taxesPaise = 0;
    let refundsPaise = 0;
    let jobPaymentPaise = 0;

    for (const entry of ledgerRows) {
      const amountPaise = Number(entry.amountPaise);
      const description =
        entry.description?.trim() ||
        entry.entryType.replace(/_/g, ' ');
      lineItems.push({
        description,
        entryType: entry.entryType,
        amountPaise,
      });
      if (entry.entryType === 'job_payment') jobPaymentPaise += amountPaise;
      else if (entry.entryType === 'platform_fee') platformFeesPaise += amountPaise;
      else if (entry.entryType === 'tax') taxesPaise += amountPaise;
      else if (entry.entryType === 'refund') refundsPaise += amountPaise;
    }

    // Fallback when no ledger rows yet (e.g. completed contact-first job unpaid/undeclared).
    if (lineItems.length === 0) {
      const agreed = Number(booking.agreedRatePaise);
      lineItems.push({
        description: 'Agreed service charge',
        entryType: 'job_payment',
        amountPaise: agreed,
      });
      jobPaymentPaise = agreed;
    }

    const subtotalPaise = jobPaymentPaise + platformFeesPaise + taxesPaise;
    const totalPaise = Math.max(0, subtotalPaise - refundsPaise);

    const paymentLabel: Invoice['payment']['label'] =
      payment.paymentStatus === 'declared_paid'
        ? 'declared_paid'
        : payment.paymentStatus === 'payment_confirmed_by_gateway'
          ? 'payment_confirmed_by_gateway'
          : 'unpaid';

    return {
      invoiceNumber: buildInvoiceNumber(booking.id, booking.createdAt),
      bookingId: booking.id,
      issuedAt: new Date().toISOString(),
      currency: 'INR',
      job: {
        status: booking.status,
        categoryId: booking.categoryId,
        scheduledStart: booking.scheduledStart
          ? new Date(booking.scheduledStart).toISOString()
          : null,
        scheduledEnd: booking.scheduledEnd
          ? new Date(booking.scheduledEnd).toISOString()
          : null,
        actualStart: booking.actualStart
          ? new Date(booking.actualStart).toISOString()
          : null,
        actualEnd: booking.actualEnd
          ? new Date(booking.actualEnd).toISOString()
          : null,
        agreedRatePaise: Number(booking.agreedRatePaise),
        agreedTerms: booking.agreedTerms ?? {},
      },
      customer: {
        id: booking.customerId,
        snapshot: booking.customerSnapshot ?? {},
      },
      partner: {
        id: booking.partnerId,
        snapshot: booking.partnerSnapshot ?? {},
      },
      lineItems,
      totals: {
        subtotalPaise,
        platformFeesPaise,
        taxesPaise,
        refundsPaise,
        totalPaise,
      },
      payment: {
        label: paymentLabel,
        displayLabel: payment.displayLabel,
        paymentMethod: payment.paymentMethod,
        reconciledIndependently: payment.reconciledIndependently,
        amountPaise: payment.amountPaise,
      },
    };
  }

  /**
   * Payment status for booking responses — labels never equate declared cash
   * with gateway confirmation (Req 20.2, 40.5).
   */
  async getBookingPaymentStatus(
    bookingId: string,
  ): Promise<BookingPaymentStatus> {
    const intents = await this.paymentIntentRepository.find({
      where: { bookingId },
    });

    const gateway = intents.find(
      (i) =>
        i.confirmationLabel === 'payment_confirmed_by_gateway' &&
        i.status === 'captured',
    );
    if (gateway) {
      return this.toBookingPaymentStatus(gateway);
    }

    const declared = intents.find(
      (i) =>
        i.confirmationLabel === 'declared_paid' &&
        (i.status === 'captured' || i.status === 'authorized'),
    );
    if (declared) {
      return this.toBookingPaymentStatus(declared);
    }

    return {
      bookingId,
      paymentStatus: 'unpaid',
      confirmationLabel: null,
      paymentMethod: null,
      displayLabel: 'unpaid',
      amountPaise: null,
      reconciledIndependently: false,
    };
  }

  private toBookingPaymentStatus(intent: PaymentIntent): BookingPaymentStatus {
    const isDeclared = intent.confirmationLabel === 'declared_paid';
    const isGateway =
      intent.confirmationLabel === 'payment_confirmed_by_gateway';

    return {
      bookingId: intent.bookingId,
      paymentStatus: isGateway
        ? 'payment_confirmed_by_gateway'
        : isDeclared
          ? 'declared_paid'
          : 'unpaid',
      confirmationLabel: isGateway
        ? 'payment_confirmed_by_gateway'
        : isDeclared
          ? 'declared_paid'
          : null,
      paymentMethod: intent.paymentMethod ?? null,
      displayLabel: isGateway
        ? 'payment confirmed by gateway'
        : isDeclared
          ? 'declared paid (self-reported; not independently reconciled)'
          : 'unpaid',
      amountPaise: intent.amountPaise != null ? Number(intent.amountPaise) : null,
      // Declared cash is never independently reconciled; gateway captures are.
      reconciledIndependently: isGateway,
    };
  }

  /**
   * Customer wallet balance + recent ledger history (Req 41.1, 41.4).
   */
  async getWalletBalance(customerId: string): Promise<{
    customerId: string;
    balancePaise: number;
    currency: 'INR';
    referralCode: string;
    transactions: Array<{
      id: string;
      entryType: string;
      amountPaise: number;
      direction: 'credit' | 'debit';
      description: string | null;
      bookingId: string | null;
      createdAt: Date;
    }>;
  }> {
    const wallet = await this.getOrCreateLedgerAccount('customer', customerId, 'wallet');
    const balancePaise = await this.getAccountBalancePaise(wallet.id);
    const [credits, debits] = await Promise.all([
      this.ledgerEntryRepository.find({ where: { creditAccountId: wallet.id } }),
      this.ledgerEntryRepository.find({ where: { debitAccountId: wallet.id } }),
    ]);
    const transactions = [...credits, ...debits]
      .sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      )
      .slice(0, 50)
      .map((e) => ({
        id: e.id,
        entryType: e.entryType,
        amountPaise: Number(e.amountPaise),
        direction: (e.creditAccountId === wallet.id ? 'credit' : 'debit') as
          | 'credit'
          | 'debit',
        description: e.description ?? null,
        bookingId: e.bookingId ?? null,
        createdAt: e.createdAt,
      }));

    const referralCode = await this.ensureReferralCode(customerId);

    return {
      customerId,
      balancePaise,
      currency: 'INR',
      referralCode,
      transactions,
    };
  }

  /**
   * Credit/debit customer wallet via immutable ledger entries (Req 41.1, 41.4, 41.5).
   * Debits that would make balance < 0 are rejected before insert.
   */
  async processWalletTransaction(
    customerId: string,
    dto: WalletTransactionDto,
  ): Promise<{
    balancePaise: number;
    entry: LedgerEntry;
  }> {
    if (dto.category === 'external_withdraw' && !isWalletExternalWithdrawEnabled()) {
      throw new ForbiddenException({
        code: 'WALLET_EXTERNAL_WITHDRAW_DISABLED',
        message:
          'Wallet credits cannot be withdrawn to external accounts unless enabled by admin configuration',
        correlationId: crypto.randomUUID(),
      });
    }

    if (dto.type === 'debit' && dto.category === 'platform_credit') {
      throw new BadRequestException({
        code: 'INVALID_WALLET_CATEGORY',
        message: 'platform_credit is a credit-only category',
        correlationId: crypto.randomUUID(),
      });
    }

    let amountPaise: number;
    try {
      amountPaise = assertPositiveIntegerPaise(dto.amountPaise);
    } catch (err) {
      if (err instanceof InvalidAmountPaiseError) {
        throw new BadRequestException({
          code: err.code,
          message: err.message,
          correlationId: crypto.randomUUID(),
        });
      }
      throw err;
    }

    const wallet = await this.getOrCreateLedgerAccount('customer', customerId, 'wallet');
    const platformWallet = await this.getOrCreateLedgerAccount(
      'platform',
      PLATFORM_LEDGER_OWNER_ID,
      'wallet',
    );

    const correlationId = crypto.randomUUID();
    const noteSuffix = dto.note?.trim() ? `; note=${dto.note.trim()}` : '';
    const description = `wallet_${dto.type}; category=${dto.category}${noteSuffix}`;

    let entry: LedgerEntry;
    if (dto.type === 'credit') {
      entry = await this.createLedgerEntry({
        debitAccountId: platformWallet.id,
        creditAccountId: wallet.id,
        amountPaise,
        entryType: 'wallet_credit',
        bookingId: dto.bookingId ?? null,
        correlationId,
        description,
      });
    } else {
      entry = await this.createLedgerEntry({
        debitAccountId: wallet.id,
        creditAccountId: platformWallet.id,
        amountPaise,
        entryType: 'wallet_debit',
        bookingId: dto.bookingId ?? null,
        correlationId,
        description,
      });
    }

    const balancePaise = await this.getAccountBalancePaise(wallet.id);
    return { balancePaise, entry };
  }

  /**
   * Attach a referrer's code to the authenticated customer (once) — Req 41.2.
   */
  async claimReferralCode(
    customerId: string,
    dto: ClaimReferralDto,
  ): Promise<{ referralCode: string; referrerUserId: string }> {
    if (!this.userRepository) {
      throw new BadRequestException({
        code: 'USER_REPO_UNAVAILABLE',
        message: 'User repository is not configured',
        correlationId: crypto.randomUUID(),
      });
    }

    const customer = await this.userRepository.findOne({ where: { id: customerId } });
    if (!customer) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer not found',
        correlationId: crypto.randomUUID(),
      });
    }
    if (customer.referredByUserId) {
      throw new ConflictException({
        code: 'REFERRAL_ALREADY_CLAIMED',
        message: 'Referral code already claimed for this customer',
        correlationId: crypto.randomUUID(),
      });
    }

    const code = dto.referralCode.trim().toUpperCase();
    const referrer = await this.userRepository.findOne({
      where: { referralCode: code },
    });
    if (!referrer) {
      throw new NotFoundException({
        code: 'REFERRAL_CODE_NOT_FOUND',
        message: `Referral code '${code}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (referrer.id === customerId) {
      throw new BadRequestException({
        code: 'REFERRAL_SELF_NOT_ALLOWED',
        message: 'Cannot claim your own referral code',
        correlationId: crypto.randomUUID(),
      });
    }

    customer.referredByUserId = referrer.id;
    await this.userRepository.save(customer);
    await this.ensureReferralCode(customerId);

    return { referralCode: code, referrerUserId: referrer.id };
  }

  /**
   * On first completed booking by a referee, credit both wallets (Req 41.2).
   * Idempotent via referral_rewards unique (referee_user_id).
   */
  async processReferralRewardsOnFirstCompletion(
    bookingId: string,
  ): Promise<ReferralReward | null> {
    if (!this.userRepository || !this.referralRewardRepository) {
      return null;
    }

    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) return null;

    const referee = await this.userRepository.findOne({
      where: { id: booking.customerId },
    });
    if (!referee?.referredByUserId) return null;

    const existing = await this.referralRewardRepository.findOne({
      where: { refereeUserId: referee.id },
    });
    if (existing) return existing;

    // First completion only — any prior CUSTOMER_CONFIRMED / CLOSED booking blocks reward.
    const prior = await this.bookingRepository.find({
      where: { customerId: referee.id },
    });
    const priorCompleted = prior.filter(
      (b) =>
        b.id !== bookingId &&
        (b.status === 'CUSTOMER_CONFIRMED' || b.status === 'CLOSED'),
    );
    if (priorCompleted.length > 0) return null;

    const rewardPaise = getReferralRewardPaise();

    await this.processWalletTransaction(referee.referredByUserId, {
      type: 'credit',
      amountPaise: rewardPaise,
      category: 'referral_bonus',
      bookingId,
      note: `referrer_bonus_for_referee=${referee.id}`,
    });
    await this.processWalletTransaction(referee.id, {
      type: 'credit',
      amountPaise: rewardPaise,
      category: 'referral_bonus',
      bookingId,
      note: `referee_bonus_from_referrer=${referee.referredByUserId}`,
    });

    return this.referralRewardRepository.save(
      this.referralRewardRepository.create({
        refereeUserId: referee.id,
        referrerUserId: referee.referredByUserId,
        bookingId,
        referrerCreditPaise: String(rewardPaise),
        refereeCreditPaise: String(rewardPaise),
      }),
    );
  }

  /**
   * Coupon redemption + best-coupon suggestion at checkout (Req 41.3).
   */
  async applyCoupon(
    customerId: string,
    dto: ApplyCouponDto,
  ): Promise<{
    applied: boolean;
    couponCode: string | null;
    discountPaise: number;
    checkoutAmountPaise: number;
    payablePaise: number;
    suggestion?: {
      couponCode: string;
      discountPaise: number;
      description: string | null;
    } | null;
    redemptionId?: string;
  }> {
    if (!this.couponRepository || !this.couponRedemptionRepository) {
      throw new BadRequestException({
        code: 'COUPON_REPO_UNAVAILABLE',
        message: 'Coupon repository is not configured',
        correlationId: crypto.randomUUID(),
      });
    }

    let checkoutAmountPaise: number;
    try {
      checkoutAmountPaise = assertPositiveIntegerPaise(dto.checkoutAmountPaise);
    } catch (err) {
      if (err instanceof InvalidAmountPaiseError) {
        throw new BadRequestException({
          code: err.code,
          message: err.message,
          correlationId: crypto.randomUUID(),
        });
      }
      throw err;
    }

    const rawCode = (dto.couponCode ?? '').trim().toUpperCase();
    const suggestOnly =
      dto.suggestBest === true || rawCode === '' || rawCode === 'BEST';

    if (suggestOnly) {
      const best = await this.findBestCoupon(customerId, checkoutAmountPaise);
      return {
        applied: false,
        couponCode: best?.code ?? null,
        discountPaise: best?.discountPaise ?? 0,
        checkoutAmountPaise,
        payablePaise: checkoutAmountPaise - (best?.discountPaise ?? 0),
        suggestion: best
          ? {
              couponCode: best.code,
              discountPaise: best.discountPaise,
              description: best.description,
            }
          : null,
      };
    }

    const code = rawCode;
    const coupon = await this.couponRepository.findOne({ where: { code } });
    if (!coupon) {
      throw new NotFoundException({
        code: 'COUPON_NOT_FOUND',
        message: `Coupon '${code}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    this.assertCouponRedeemable(coupon, checkoutAmountPaise);

    const customerUses = await this.couponRedemptionRepository.find({
      where: { couponId: coupon.id, customerId },
    });
    if (customerUses.length >= coupon.perCustomerLimit) {
      throw new ConflictException({
        code: 'COUPON_CUSTOMER_LIMIT',
        message: 'Per-customer usage limit reached for this coupon',
        correlationId: crypto.randomUUID(),
      });
    }

    const discountPaise = this.computeCouponDiscount(coupon, checkoutAmountPaise);
    if (discountPaise <= 0) {
      throw new BadRequestException({
        code: 'COUPON_NO_DISCOUNT',
        message: 'Coupon yields no discount for this checkout amount',
        correlationId: crypto.randomUUID(),
      });
    }

    const redemption = await this.couponRedemptionRepository.save(
      this.couponRedemptionRepository.create({
        couponId: coupon.id,
        customerId,
        bookingId: dto.bookingId ?? null,
        checkoutAmountPaise: String(checkoutAmountPaise),
        discountPaise: String(discountPaise),
      }),
    );

    coupon.redemptionCount += 1;
    await this.couponRepository.save(coupon);

    const best = await this.findBestCoupon(customerId, checkoutAmountPaise);

    return {
      applied: true,
      couponCode: coupon.code,
      discountPaise,
      checkoutAmountPaise,
      payablePaise: checkoutAmountPaise - discountPaise,
      redemptionId: redemption.id,
      suggestion:
        best && best.code !== coupon.code
          ? {
              couponCode: best.code,
              discountPaise: best.discountPaise,
              description: best.description,
            }
          : null,
    };
  }

  private assertCouponRedeemable(coupon: Coupon, checkoutAmountPaise: number): void {
    const now = Date.now();
    if (!coupon.active) {
      throw new ConflictException({
        code: 'COUPON_INACTIVE',
        message: 'Coupon is inactive',
        correlationId: crypto.randomUUID(),
      });
    }
    if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now) {
      throw new ConflictException({
        code: 'COUPON_NOT_STARTED',
        message: 'Coupon is not yet valid',
        correlationId: crypto.randomUUID(),
      });
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < now) {
      throw new ConflictException({
        code: 'COUPON_EXPIRED',
        message: 'Coupon has expired',
        correlationId: crypto.randomUUID(),
      });
    }
    if (
      coupon.maxRedemptions != null &&
      coupon.redemptionCount >= coupon.maxRedemptions
    ) {
      throw new ConflictException({
        code: 'COUPON_USAGE_LIMIT',
        message: 'Coupon global usage limit reached',
        correlationId: crypto.randomUUID(),
      });
    }
    if (checkoutAmountPaise < Number(coupon.minCheckoutPaise)) {
      throw new BadRequestException({
        code: 'COUPON_MIN_CHECKOUT',
        message: `Checkout must be at least ${coupon.minCheckoutPaise} paise`,
        correlationId: crypto.randomUUID(),
      });
    }
  }

  private computeCouponDiscount(coupon: Coupon, checkoutAmountPaise: number): number {
    let discount = 0;
    if (coupon.discountType === 'fixed_paise') {
      discount = Number(coupon.discountValue);
    } else {
      // discountValue stored as basis points (1000 = 10%)
      discount = Math.floor((checkoutAmountPaise * Number(coupon.discountValue)) / 10_000);
    }
    if (coupon.maxDiscountPaise != null) {
      discount = Math.min(discount, Number(coupon.maxDiscountPaise));
    }
    return Math.min(discount, checkoutAmountPaise);
  }

  private async findBestCoupon(
    customerId: string,
    checkoutAmountPaise: number,
  ): Promise<{
    code: string;
    discountPaise: number;
    description: string | null;
  } | null> {
    if (!this.couponRepository || !this.couponRedemptionRepository) return null;

    const coupons = await this.couponRepository.find({ where: { active: true } });
    let best: { code: string; discountPaise: number; description: string | null } | null =
      null;

    for (const coupon of coupons) {
      try {
        this.assertCouponRedeemable(coupon, checkoutAmountPaise);
      } catch {
        continue;
      }
      const uses = await this.couponRedemptionRepository.find({
        where: { couponId: coupon.id, customerId },
      });
      if (uses.length >= coupon.perCustomerLimit) continue;

      const discountPaise = this.computeCouponDiscount(coupon, checkoutAmountPaise);
      if (discountPaise <= 0) continue;
      if (!best || discountPaise > best.discountPaise) {
        best = {
          code: coupon.code,
          discountPaise,
          description: coupon.description ?? null,
        };
      }
    }
    return best;
  }

  private async ensureReferralCode(customerId: string): Promise<string> {
    if (!this.userRepository) {
      return generateReferralCode(customerId);
    }
    const user = await this.userRepository.findOne({ where: { id: customerId } });
    if (!user) {
      return generateReferralCode(customerId);
    }
    if (user.referralCode) {
      return user.referralCode;
    }
    user.referralCode = generateReferralCode(customerId);
    await this.userRepository.save(user);
    return user.referralCode;
  }

  /**
   * Cancel a UPI e-Mandate at any time (Req 40.6).
   * Clears `mandate_id` on the customer's matching recurring plan(s).
   */
  async cancelMandate(
    customerId: string,
    dto: CancelMandateDto,
  ): Promise<{
    mandateId: string;
    planIds: string[];
    cancelled: true;
  }> {
    if (!dto.mandateId && !dto.planId) {
      throw new BadRequestException({
        code: 'MANDATE_CANCEL_INPUT_REQUIRED',
        message: 'Provide mandateId and/or planId to cancel a mandate',
        correlationId: crypto.randomUUID(),
      });
    }

    if (!this.recurringPlanRepository || !this.mandateProvider) {
      throw new BadRequestException({
        code: 'MANDATE_PROVIDER_UNAVAILABLE',
        message: 'Mandate provider is not configured',
        correlationId: crypto.randomUUID(),
      });
    }

    let plans: RecurringBookingPlan[] = [];

    if (dto.planId) {
      const plan = await this.recurringPlanRepository.findOne({
        where: { id: dto.planId },
      });
      if (!plan) {
        throw new NotFoundException({
          code: 'RECURRING_PLAN_NOT_FOUND',
          message: `Recurring plan '${dto.planId}' not found`,
          correlationId: crypto.randomUUID(),
        });
      }
      if (plan.customerId !== customerId) {
        throw new ForbiddenException({
          code: 'MANDATE_CANCEL_FORBIDDEN',
          message: 'Only the plan customer may cancel the mandate',
          correlationId: crypto.randomUUID(),
        });
      }
      if (dto.mandateId && plan.mandateId && plan.mandateId !== dto.mandateId) {
        throw new BadRequestException({
          code: 'MANDATE_PLAN_MISMATCH',
          message: 'mandateId does not match the plan',
          correlationId: crypto.randomUUID(),
        });
      }
      plans = [plan];
    } else if (dto.mandateId) {
      plans = await this.recurringPlanRepository.find({
        where: { mandateId: dto.mandateId, customerId },
      });
      if (plans.length === 0) {
        // Still allow cancelling at the provider if the customer owns no local row,
        // but require that some plan once referenced this mandate for auth.
        // Ownership check: reject when no customer-owned plan matches.
        throw new NotFoundException({
          code: 'MANDATE_NOT_FOUND',
          message: `No mandate '${dto.mandateId}' found for this customer`,
          correlationId: crypto.randomUUID(),
        });
      }
    }

    const mandateId =
      dto.mandateId ??
      plans.find((p) => p.mandateId)?.mandateId ??
      null;

    if (!mandateId) {
      throw new NotFoundException({
        code: 'MANDATE_NOT_FOUND',
        message: 'Plan has no active mandate to cancel',
        correlationId: crypto.randomUUID(),
      });
    }

    await this.mandateProvider.cancel(mandateId);

    const clearedIds: string[] = [];
    for (const plan of plans) {
      if (plan.mandateId) {
        plan.mandateId = null;
        await this.recurringPlanRepository.save(plan);
        clearedIds.push(plan.id);
      }
    }

    return { mandateId, planIds: clearedIds, cancelled: true };
  }
}
