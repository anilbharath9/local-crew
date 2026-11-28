import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { PartnerModule } from '../partner/partner.module';
import { User } from '../auth/entities/user.entity';
import { Booking } from '../booking/entities/booking.entity';
import { RecurringBookingPlan } from '../booking/entities/recurring-booking-plan.entity';
import { Payout } from './entities/payout.entity';
import { LedgerAccount } from './entities/ledger-account.entity';
import { LedgerEntry } from './entities/ledger-entry.entity';
import { PaymentIntent } from './entities/payment-intent.entity';
import { Coupon } from './entities/coupon.entity';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import { ReferralReward } from './entities/referral-reward.entity';
import { BANK_VERIFICATION_PROVIDER } from './providers/bank-verification.provider.interface';
import { StubBankVerificationProvider } from './providers/stub-bank-verification.provider';
import { PAYMENT_GATEWAY } from './providers/payment-gateway.provider.interface';
import { StubPaymentGateway } from './providers/stub-payment-gateway.provider';
import { MANDATE_PROVIDER } from './providers/mandate-provider.interface';
import { StubMandateProvider } from './providers/stub-mandate.provider';
import { BankAccountController } from './bank-account.controller';
import { PaymentsController } from './payments.controller';
import { WalletController } from './wallet.controller';
import { CouponsController } from './coupons.controller';
import { FinanceService } from './finance.service';
import { EscrowListener } from './escrow.listener';
import {
  ESCROW_AUTO_RELEASE_QUEUE,
  EscrowAutoReleaseJob,
} from './escrow-auto-release.job';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Payout,
      LedgerAccount,
      LedgerEntry,
      PaymentIntent,
      Booking,
      RecurringBookingPlan,
      User,
      Coupon,
      CouponRedemption,
      ReferralReward,
    ]),
    BullModule.registerQueue({ name: ESCROW_AUTO_RELEASE_QUEUE }),
    AuthModule,
    PartnerModule,
  ],
  controllers: [
    BankAccountController,
    PaymentsController,
    WalletController,
    CouponsController,
  ],
  providers: [
    FinanceService,
    EscrowListener,
    EscrowAutoReleaseJob,
    {
      provide: BANK_VERIFICATION_PROVIDER,
      useClass: StubBankVerificationProvider,
    },
    {
      provide: PAYMENT_GATEWAY,
      useClass: StubPaymentGateway,
    },
    {
      provide: MANDATE_PROVIDER,
      useClass: StubMandateProvider,
    },
  ],
  exports: [TypeOrmModule, FinanceService, MANDATE_PROVIDER],
})
export class FinanceModule {}
