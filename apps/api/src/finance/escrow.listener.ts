import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  BOOKING_STATUS_CHANGED_EVENT,
  BookingStatusChangedEventPayload,
} from '../realtime/domain-events';
import { FinanceService } from './finance.service';

/**
 * Hooks escrow hold / schedule / release into booking lifecycle (Req 40.4).
 */
@Injectable()
export class EscrowListener {
  private readonly logger = new Logger(EscrowListener.name);

  constructor(private readonly financeService: FinanceService) {}

  @OnEvent(BOOKING_STATUS_CHANGED_EVENT)
  async onBookingStatusChanged(payload: BookingStatusChangedEventPayload): Promise<void> {
    try {
      if (payload.toState === 'CONFIRMED') {
        const held = await this.financeService.holdEscrowForBooking(payload.bookingId);
        if (held.length > 0) {
          this.logger.log(
            `Escrow held for booking ${payload.bookingId} (${held.length} payment intent(s))`,
          );
        }
        return;
      }

      if (payload.toState === 'SERVICE_MARKED_COMPLETE') {
        await this.financeService.scheduleEscrowAutoRelease(payload.bookingId);
        return;
      }

      if (payload.toState === 'CUSTOMER_CONFIRMED') {
        const result = await this.financeService.releaseEscrowForBooking(payload.bookingId, {
          reason: 'customer_confirmed_escrow_release',
        });
        if (result.intents.length > 0) {
          this.logger.log(
            `Escrow released for booking ${payload.bookingId}: ${result.entries.length} ledger entries`,
          );
        }

        const reward = await this.financeService.processReferralRewardsOnFirstCompletion(
          payload.bookingId,
        );
        if (reward) {
          this.logger.log(
            `Referral rewards credited for booking ${payload.bookingId} (referee=${reward.refereeUserId})`,
          );
        }
      }
    } catch (err) {
      this.logger.error(
        `Escrow handler failed for booking ${payload.bookingId} → ${payload.toState}`,
        err instanceof Error ? err.stack : err,
      );
    }
  }
}
