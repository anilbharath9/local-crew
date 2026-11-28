import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Device } from '../auth/entities/device.entity';
import { User } from '../auth/entities/user.entity';
import {
  SMS_PROVIDER,
  SmsProvider,
} from '../auth/providers/sms.provider.interface';
import { Partner } from '../partner/entities/partner.entity';
import { CHAT_MESSAGE_CREATED_EVENT } from '../chat/chat.constants';
import type { ChatMessageCreatedPayload } from '../chat/chat.service';
import {
  BOOKING_STATUS_CHANGED_EVENT,
  BookingStatusChangedEventPayload,
  LEAD_ROUTED_EVENT,
  LEAD_STATUS_CHANGED_EVENT,
  LeadRoutedEventPayload,
  LeadStatusChangedEventPayload,
  VERIFICATION_STATUS_CHANGED_EVENT,
  VerificationStatusChangedEventPayload,
} from '../realtime/domain-events';
import { NotificationDedupStore } from './notification-dedup.store';
import { sanitizePushPreview } from './notification-privacy';
import {
  NotificationUrgency,
  QuietHoursConfig,
  parseQuietHoursConfig,
  shouldSendNotification,
} from './notification-quiet-hours';
import {
  NotificationEventType,
  NotifyRequest,
} from './notification.types';
import {
  PUSH_PROVIDER,
  PushProvider,
} from './providers/push.provider.interface';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly quietHours: QuietHoursConfig;

  constructor(
    @Inject(PUSH_PROVIDER)
    private readonly pushProvider: PushProvider,
    @Inject(SMS_PROVIDER)
    private readonly smsProvider: SmsProvider,
    @InjectRepository(Device)
    private readonly deviceRepository: Repository<Device>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dedupStore: NotificationDedupStore,
    private readonly config: ConfigService,
  ) {
    this.quietHours = parseQuietHoursConfig({
      start: this.config.get<string>('QUIET_HOURS_START'),
      end: this.config.get<string>('QUIET_HOURS_END'),
      timezone: this.config.get<string>('QUIET_HOURS_TIMEZONE'),
    });
  }

  /**
   * Quiet-hours gate (Req 44.4). Urgent events always return true.
   */
  shouldSend(
    urgency: NotificationUrgency,
    recipientTimezone?: string | null,
    now: Date = new Date(),
  ): boolean {
    return shouldSendNotification({
      urgency,
      recipientTimezone,
      now,
      config: this.quietHours,
    });
  }

  @OnEvent(LEAD_ROUTED_EVENT)
  async onLeadRouted(payload: LeadRoutedEventPayload): Promise<void> {
    if (payload.partnerIds.length === 0) {
      return;
    }

    const partners = await this.partnerRepository.find({
      where: { id: In(payload.partnerIds) },
    });
    const recipients = partners.map((p) => ({ userId: p.userId, partnerId: p.id }));

    await this.notify({
      eventType: 'lead.routed',
      entityId: payload.leadId,
      recipients,
      title: 'New lead',
      body: 'A new service request is available. Open the app to respond.',
      urgency: 'urgent',
      data: {
        eventType: 'lead.routed',
        leadId: payload.leadId,
        categoryId: payload.categoryId,
        correlationId: payload.correlationId,
      },
      smsFallback: {
        kind: 'new_lead',
        message:
          'Local Crew: New lead available. Open the Partner app now — SLA countdown has started.',
        recipientUserIds: recipients.map((r) => r.userId),
      },
    });
  }

  @OnEvent(LEAD_STATUS_CHANGED_EVENT)
  async onLeadStatusChanged(payload: LeadStatusChangedEventPayload): Promise<void> {
    await this.notify({
      eventType: 'lead.status_changed',
      entityId: payload.leadId,
      recipients: [{ userId: payload.customerId }],
      title: 'Lead update',
      body: `Your request status is now ${payload.toState}.`,
      urgency: 'normal',
      data: {
        eventType: 'lead.status_changed',
        leadId: payload.leadId,
        fromState: payload.fromState,
        toState: payload.toState,
        correlationId: payload.correlationId,
      },
    });
  }

  @OnEvent(BOOKING_STATUS_CHANGED_EVENT)
  async onBookingStatusChanged(payload: BookingStatusChangedEventPayload): Promise<void> {
    const recipients: NotifyRequest['recipients'] = [
      { userId: payload.customerId },
    ];

    const partner = await this.partnerRepository.findOne({
      where: { id: payload.partnerId },
    });
    if (partner && partner.userId !== payload.customerId) {
      recipients.push({ userId: partner.userId, partnerId: partner.id });
    }

    const arrived = payload.toState === 'ARRIVED';
    const dispatched = payload.toState === 'EN_ROUTE';
    const urgency: NotificationUrgency =
      arrived || dispatched ? 'urgent' : 'normal';

    await this.notify({
      eventType: 'booking.status_changed',
      entityId: payload.bookingId,
      recipients,
      title: arrived
        ? 'Partner arrived'
        : dispatched
          ? 'Partner on the way'
          : 'Booking update',
      body: arrived
        ? 'Your partner has arrived.'
        : dispatched
          ? 'Your partner is on the way.'
          : `Booking status is now ${payload.toState}.`,
      urgency,
      previewVariant: arrived ? 'arrived' : dispatched ? 'dispatched' : 'default',
      data: {
        eventType: 'booking.status_changed',
        bookingId: payload.bookingId,
        fromState: payload.fromState,
        toState: payload.toState,
        correlationId: payload.correlationId,
      },
      smsFallback: arrived
        ? {
            kind: 'partner_arrived',
            message: 'Local Crew: Your partner has arrived. Open the app for details.',
            recipientUserIds: [payload.customerId],
          }
        : undefined,
    });
  }

  @OnEvent(VERIFICATION_STATUS_CHANGED_EVENT)
  async onVerificationStatusChanged(
    payload: VerificationStatusChangedEventPayload,
  ): Promise<void> {
    await this.notify({
      eventType: 'verification.status_changed',
      entityId: payload.caseId,
      recipients: [{ userId: payload.partnerUserId, partnerId: payload.partnerId }],
      title: 'Verification update',
      body: `Your verification status is now ${payload.toState}.`,
      urgency: 'normal',
      data: {
        eventType: 'verification.status_changed',
        caseId: payload.caseId,
        fromState: payload.fromState,
        toState: payload.toState,
        correlationId: payload.correlationId,
      },
    });
  }

  /** Task 89 listens as `chat.message_received` (maps from chat.message_created). */
  @OnEvent(CHAT_MESSAGE_CREATED_EVENT)
  async onChatMessageCreated(payload: ChatMessageCreatedPayload): Promise<void> {
    const senderUserId = payload.message.senderUserId;
    const candidateUserIds = new Set<string>();

    if (payload.customerId) {
      candidateUserIds.add(payload.customerId);
    }
    if (payload.partnerUserId) {
      candidateUserIds.add(payload.partnerUserId);
    }
    if (payload.requesterUserId) {
      candidateUserIds.add(payload.requesterUserId);
    }
    if (payload.assignedAgentUserId) {
      candidateUserIds.add(payload.assignedAgentUserId);
    }

    candidateUserIds.delete(senderUserId);

    if (candidateUserIds.size === 0) {
      return;
    }

    await this.notify({
      eventType: 'chat.message_received',
      entityId: payload.message.id,
      recipients: [...candidateUserIds].map((userId) => ({ userId })),
      title: 'New message',
      body: 'You have a new chat message. Open the app to read it.',
      urgency: 'normal',
      data: {
        eventType: 'chat.message_received',
        roomId: payload.roomId,
        messageId: payload.message.id,
      },
    });
  }

  /**
   * Look up devices with push tokens, apply quiet hours + privacy, 60s dedup,
   * push with one retry, then SMS fallback for time-critical kinds.
   */
  async notify(
    request: NotifyRequest,
  ): Promise<{
    sent: number;
    suppressed: number;
    quietHoursSuppressed: number;
    smsSent: number;
  }> {
    const userIds = [...new Set(request.recipients.map((r) => r.userId))];
    if (userIds.length === 0) {
      return { sent: 0, suppressed: 0, quietHoursSuppressed: 0, smsSent: 0 };
    }

    const users = await this.userRepository.find({
      where: { id: In(userIds) },
    });
    const userById = new Map(users.map((u) => [u.id, u]));

    const urgency = request.urgency ?? 'normal';
    const now = request.now ?? new Date();
    const allowedUserIds: string[] = [];
    let quietHoursSuppressed = 0;

    for (const userId of userIds) {
      const user = userById.get(userId);
      if (
        this.shouldSend(
          urgency,
          user?.timezone ?? this.quietHours.defaultTimezone,
          now,
        )
      ) {
        allowedUserIds.push(userId);
      } else {
        quietHoursSuppressed += 1;
        this.logger.debug(
          `Quiet hours suppressed ${request.eventType} for user=${userId}`,
        );
      }
    }

    if (allowedUserIds.length === 0) {
      return { sent: 0, suppressed: 0, quietHoursSuppressed, smsSent: 0 };
    }

    const preview = sanitizePushPreview({
      eventType: request.eventType,
      title: request.title,
      body: request.body,
      data: request.data,
      previewVariant: request.previewVariant,
    });

    const sanitizedRequest: NotifyRequest = {
      ...request,
      title: preview.title,
      body: preview.body,
      data: preview.data,
    };

    const devices = await this.deviceRepository.find({
      where: {
        userId: In(allowedUserIds),
        pushToken: Not(IsNull()),
      },
    });

    let sent = 0;
    let suppressed = 0;
    const pushSucceededByUser = new Set<string>();
    const pushAttemptedByUser = new Set<string>();

    for (const device of devices) {
      const token = device.pushToken?.trim();
      if (!token) {
        continue;
      }

      pushAttemptedByUser.add(device.userId);

      if (this.dedupStore.claim(request.eventType, request.entityId, device.id)) {
        suppressed += 1;
        this.logger.debug(
          `Suppressed duplicate ${request.eventType} for entity=${request.entityId} device=${device.id}`,
        );
        continue;
      }

      const result = await this.sendPushWithRetry(token, sanitizedRequest, device.id);

      if (result.success) {
        sent += 1;
        pushSucceededByUser.add(device.userId);
      } else {
        this.logger.warn(
          `Push failed after retry event=${request.eventType} entity=${request.entityId} device=${device.id} code=${result.errorCode ?? 'unknown'}`,
        );
      }
    }

    const smsSent = await this.maybeSendSmsFallbacks(
      sanitizedRequest,
      allowedUserIds,
      pushSucceededByUser,
      pushAttemptedByUser,
      userById,
    );

    return { sent, suppressed, quietHoursSuppressed, smsSent };
  }

  /** Exposed for unit tests that drive delivery without EventEmitter. */
  async notifyForTest(request: NotifyRequest) {
    return this.notify(request);
  }

  private async sendPushWithRetry(
    token: string,
    request: NotifyRequest,
    deviceId: string,
  ) {
    const payload = {
      token,
      notification: {
        title: request.title,
        body: request.body,
        data: request.data,
      },
    };

    const first = await this.pushProvider.sendPush(payload);
    if (first.success) {
      return first;
    }

    this.logger.debug(
      `Retrying push once for device=${deviceId} event=${request.eventType}`,
    );
    return this.pushProvider.sendPush(payload);
  }

  private async maybeSendSmsFallbacks(
    request: NotifyRequest,
    userIds: string[],
    pushSucceededByUser: Set<string>,
    pushAttemptedByUser: Set<string>,
    userById: Map<string, User>,
  ): Promise<number> {
    const fallback = request.smsFallback;
    if (!fallback) {
      return 0;
    }

    const eligible = new Set(fallback.recipientUserIds ?? userIds);
    const needsSms = userIds.filter(
      (userId) => eligible.has(userId) && !pushSucceededByUser.has(userId),
    );

    if (needsSms.length === 0) {
      return 0;
    }

    let smsSent = 0;
    for (const userId of needsSms) {
      const user = userById.get(userId);
      const phone = user?.phoneE164?.trim();
      if (!phone) {
        this.logger.warn(
          `SMS fallback skipped — no phone for user=${userId} kind=${fallback.kind}`,
        );
        continue;
      }

      const smsDeviceKey = `user:${userId}`;
      if (
        this.dedupStore.claim(
          `sms:${fallback.kind}`,
          request.entityId,
          smsDeviceKey,
        )
      ) {
        continue;
      }

      if (
        pushAttemptedByUser.has(userId) === false &&
        pushSucceededByUser.has(userId) === false
      ) {
        this.logger.debug(
          `No push token for user=${userId}; sending SMS fallback kind=${fallback.kind}`,
        );
      }

      const result = await this.smsProvider.sendSms({
        to: phone,
        message: fallback.message,
      });

      if (result.success) {
        smsSent += 1;
      } else {
        this.logger.warn(
          `SMS fallback failed kind=${fallback.kind} entity=${request.entityId} user=${userId}`,
        );
      }
    }

    return smsSent;
  }
}

export type { NotificationEventType };
