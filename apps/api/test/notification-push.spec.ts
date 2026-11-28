import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationDedupStore } from '../src/notification/notification-dedup.store';
import { NotificationService } from '../src/notification/notification.service';
import { PushProvider } from '../src/notification/providers/push.provider.interface';
import { StubPushProvider } from '../src/notification/providers/stub-push.provider';
import {
  BOOKING_STATUS_CHANGED_EVENT,
  LEAD_ROUTED_EVENT,
  LEAD_STATUS_CHANGED_EVENT,
  VERIFICATION_STATUS_CHANGED_EVENT,
} from '../src/realtime/domain-events';
import { CHAT_MESSAGE_CREATED_EVENT } from '../src/chat/chat.constants';

type DeviceRow = { id: string; userId: string; pushToken: string | null };

function extractUserIds(whereUserId: unknown): string[] | null {
  if (Array.isArray(whereUserId)) {
    return whereUserId as string[];
  }
  if (whereUserId && typeof whereUserId === 'object') {
    const op = whereUserId as { value?: unknown; _value?: unknown };
    if (Array.isArray(op.value)) {
      return op.value as string[];
    }
    if (Array.isArray(op._value)) {
      return op._value as string[];
    }
  }
  return null;
}

function mockDeviceFind(devices: DeviceRow[]) {
  return vi.fn().mockImplementation(async (opts?: { where?: { userId?: unknown } }) => {
    const ids = extractUserIds(opts?.where?.userId);
    if (!ids) {
      return devices;
    }
    return devices.filter((d) => ids.includes(d.userId));
  });
}

describe('NotificationService push delivery (Task 89)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const partnerUserId = '22222222-2222-4222-8222-222222222222';
  const partnerId = '33333333-3333-4333-8333-333333333333';
  const deviceId = '44444444-4444-4444-8444-444444444444';
  const pushToken = 'fcm_token_demo_abc';

  let pushProvider: PushProvider;
  let smsProvider: { sendSms: ReturnType<typeof vi.fn> };
  let deviceRepository: { find: ReturnType<typeof vi.fn> };
  let partnerRepository: { find: ReturnType<typeof vi.fn>; findOne: ReturnType<typeof vi.fn> };
  let userRepository: { find: ReturnType<typeof vi.fn> };
  let dedupStore: NotificationDedupStore;
  let service: NotificationService;

  const config = {
    get: vi.fn((key: string) => {
      if (key === 'QUIET_HOURS_START') return '22';
      if (key === 'QUIET_HOURS_END') return '8';
      if (key === 'QUIET_HOURS_TIMEZONE') return 'Asia/Kolkata';
      return undefined;
    }),
  };

  beforeEach(() => {
    pushProvider = {
      sendPush: vi.fn().mockResolvedValue({ success: true, messageId: 'msg_1' }),
    };
    smsProvider = {
      sendSms: vi.fn().mockResolvedValue({ success: true, messageId: 'sms_1' }),
    };
    deviceRepository = {
      find: mockDeviceFind([{ id: deviceId, userId, pushToken }]),
    };
    partnerRepository = {
      find: vi.fn().mockResolvedValue([{ id: partnerId, userId: partnerUserId }]),
      findOne: vi.fn().mockResolvedValue({ id: partnerId, userId: partnerUserId }),
    };
    userRepository = {
      find: vi.fn().mockImplementation(async () => [
        { id: userId, phoneE164: '+919999900001', timezone: 'Asia/Kolkata' },
        { id: partnerUserId, phoneE164: '+919999900010', timezone: 'Asia/Kolkata' },
      ]),
    };
    dedupStore = new NotificationDedupStore();
    service = new NotificationService(
      pushProvider,
      smsProvider as any,
      deviceRepository as any,
      partnerRepository as any,
      userRepository as any,
      dedupStore,
      config as any,
    );
    // Quiet-hours coverage lives in notification-quiet-hours.spec.ts
    vi.spyOn(service, 'shouldSend').mockReturnValue(true);
  });

  it('sends push for lead.routed to partner devices with push tokens', async () => {
    deviceRepository.find = mockDeviceFind([
      { id: deviceId, userId: partnerUserId, pushToken },
    ]);

    await service.onLeadRouted({
      leadId: 'lead-1',
      categoryId: 'cat-1',
      partnerIds: [partnerId],
      correlationId: 'corr-1',
    });

    expect(partnerRepository.find).toHaveBeenCalled();
    expect(pushProvider.sendPush).toHaveBeenCalledWith(
      expect.objectContaining({
        token: pushToken,
        notification: expect.objectContaining({
          title: 'New lead',
          data: expect.objectContaining({ eventType: 'lead.routed', leadId: 'lead-1' }),
        }),
      }),
    );
  });

  it('suppresses duplicate notifications within 60 seconds for same event/entity/device', async () => {
    const first = await service.notifyForTest({
      eventType: 'booking.status_changed',
      entityId: 'booking-1',
      recipients: [{ userId }],
      title: 'Booking update',
      body: 'Status changed',
    });
    const second = await service.notifyForTest({
      eventType: 'booking.status_changed',
      entityId: 'booking-1',
      recipients: [{ userId }],
      title: 'Booking update',
      body: 'Status changed',
    });

    expect(first).toEqual({
      sent: 1,
      suppressed: 0,
      quietHoursSuppressed: 0,
      smsSent: 0,
    });
    expect(second).toEqual({
      sent: 0,
      suppressed: 1,
      quietHoursSuppressed: 0,
      smsSent: 0,
    });
    expect(pushProvider.sendPush).toHaveBeenCalledTimes(1);
  });

  it('allows the same event again after the 60-second window expires', async () => {
    const now = Date.now();
    expect(dedupStore.claim('lead.status_changed', 'lead-2', deviceId, now)).toBe(false);
    expect(
      dedupStore.claim(
        'lead.status_changed',
        'lead-2',
        deviceId,
        now + NotificationDedupStore.WINDOW_MS + 1,
      ),
    ).toBe(false);
  });

  it('notifies customer on lead.status_changed', async () => {
    await service.onLeadStatusChanged({
      leadId: 'lead-3',
      customerId: userId,
      fromState: 'SUBMITTED',
      toState: 'ROUTED',
      correlationId: 'corr-3',
    });

    expect(pushProvider.sendPush).toHaveBeenCalledWith(
      expect.objectContaining({
        token: pushToken,
        notification: expect.objectContaining({
          data: expect.objectContaining({
            eventType: 'lead.status_changed',
            toState: 'ROUTED',
          }),
        }),
      }),
    );
  });

  it('notifies customer and partner on booking.status_changed', async () => {
    deviceRepository.find = mockDeviceFind([
      { id: deviceId, userId, pushToken },
      { id: 'dev-partner', userId: partnerUserId, pushToken: 'fcm_partner' },
    ]);

    await service.onBookingStatusChanged({
      bookingId: 'booking-9',
      customerId: userId,
      partnerId,
      fromState: 'CONFIRMED',
      toState: 'EN_ROUTE',
      correlationId: 'corr-9',
    });

    expect(pushProvider.sendPush).toHaveBeenCalledTimes(2);
  });

  it('notifies partner on verification.status_changed', async () => {
    deviceRepository.find = mockDeviceFind([
      { id: deviceId, userId: partnerUserId, pushToken },
    ]);

    await service.onVerificationStatusChanged({
      caseId: 'case-1',
      partnerId,
      partnerUserId,
      categoryId: 'cat-1',
      fromState: 'pending_human_review',
      toState: 'approved',
      correlationId: 'corr-v',
    });

    expect(pushProvider.sendPush).toHaveBeenCalledWith(
      expect.objectContaining({
        notification: expect.objectContaining({
          data: expect.objectContaining({
            eventType: 'verification.status_changed',
            toState: 'approved',
          }),
        }),
      }),
    );
  });

  it('notifies chat recipients except the sender (chat.message_received)', async () => {
    deviceRepository.find = mockDeviceFind([
      { id: 'dev-customer', userId, pushToken: 'fcm_customer' },
      { id: 'dev-partner', userId: partnerUserId, pushToken: 'fcm_partner' },
    ]);

    await service.onChatMessageCreated({
      roomId: 'room-1',
      message: {
        id: 'msg-1',
        roomId: 'room-1',
        senderUserId: userId,
        senderRole: 'customer',
        bodyText: 'hello',
        imageUrl: null,
        createdAt: new Date().toISOString(),
      } as any,
      customerId: userId,
      partnerUserId,
      roomType: 'booking',
      requesterUserId: null,
      assignedAgentUserId: null,
      queueStatus: null,
    });

    expect(pushProvider.sendPush).toHaveBeenCalledTimes(1);
    expect(pushProvider.sendPush).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'fcm_partner',
        notification: expect.objectContaining({
          data: expect.objectContaining({ eventType: 'chat.message_received' }),
        }),
      }),
    );
  });

  it('skips devices without a push token', async () => {
    deviceRepository.find = mockDeviceFind([
      { id: deviceId, userId, pushToken: null },
    ]);

    const result = await service.notifyForTest({
      eventType: 'lead.routed',
      entityId: 'lead-x',
      recipients: [{ userId }],
      title: 'New lead',
      body: 'Available',
    });

    expect(result).toEqual({
      sent: 0,
      suppressed: 0,
      quietHoursSuppressed: 0,
      smsSent: 0,
    });
    expect(pushProvider.sendPush).not.toHaveBeenCalled();
  });
});

describe('StubPushProvider', () => {
  it('logs and returns success without calling FCM', async () => {
    const stub = new StubPushProvider();
    const result = await stub.sendPush({
      token: 'fcm_token_xyz',
      notification: { title: 'Test', body: 'Hello' },
    });
    expect(result.success).toBe(true);
    expect(result.messageId).toMatch(/^stub_push_/);
  });
});

describe('Task 89 domain event constants', () => {
  it('exports the events NotificationService consumes', () => {
    expect(LEAD_ROUTED_EVENT).toBe('lead.routed');
    expect(LEAD_STATUS_CHANGED_EVENT).toBe('lead.status_changed');
    expect(BOOKING_STATUS_CHANGED_EVENT).toBe('booking.status_changed');
    expect(VERIFICATION_STATUS_CHANGED_EVENT).toBe('verification.status_changed');
    expect(CHAT_MESSAGE_CREATED_EVENT).toBe('chat.message_created');
  });
});
