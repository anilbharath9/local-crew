import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  BOOKING_STATUS_CHANGED_EVENT,
  BookingStatusChangedEventPayload,
  LEAD_STATUS_CHANGED_EVENT,
  LeadStatusChangedEventPayload,
} from '../realtime/domain-events';
import { ChatService } from './chat.service';

@Injectable()
export class ChatLifecycleListener {
  private readonly logger = new Logger(ChatLifecycleListener.name);

  constructor(private readonly chatService: ChatService) {}

  @OnEvent(LEAD_STATUS_CHANGED_EVENT)
  async onLeadStatusChanged(payload: LeadStatusChangedEventPayload): Promise<void> {
    try {
      await this.chatService.disableRoomOnLeadStatus(payload.leadId, payload.toState);
    } catch (error: unknown) {
      this.logger.error(
        `Failed to disable chat for lead ${payload.leadId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  @OnEvent(BOOKING_STATUS_CHANGED_EVENT)
  async onBookingStatusChanged(payload: BookingStatusChangedEventPayload): Promise<void> {
    try {
      await this.chatService.disableRoomOnBookingStatus(payload.bookingId, payload.toState);
    } catch (error: unknown) {
      this.logger.error(
        `Failed to disable chat for booking ${payload.bookingId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}