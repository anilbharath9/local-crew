import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { NotificationDedupStore } from '../src/notification/notification-dedup.store';
import { NotificationService } from '../src/notification/notification.service';
import { PushProvider } from '../src/notification/providers/push.provider.interface';
import { resolveSmsProvider } from '../src/auth/providers/sms.provider.factory';
import { StubSmsProvider } from '../src/auth/providers/stub-sms.provider';
import { Msg91SmsProvider } from '../src/auth/providers/msg91-sms.provider';
import { TwilioSmsProvider } from '../src/auth/providers/twilio-sms.provider';

describe('SMS provider selection (Task 90)', () => {
  const stub = new StubSmsProvider();
  const msg91 = { sendSms: vi.fn() } as unknown as Msg91SmsProvider;
  const twilio = { sendSms: vi.fn() } as unknown as TwilioSmsProvider;

  it('defaults to stub when USE_STUB_SMS is true', () => {
    const config = {
      get: vi.fn((key: string, fallback?: string) => {
        if (key === 'USE_STUB_SMS') return 'true';
        return fallback;
      }),
    } as unknown as ConfigService;

    expect(resolveSmsProvider(config, stub, msg91, twilio)).toBe(stub);
  });

  it('selects MSG91 when stub is off and SMS_PROVIDER=msg91', () => {
    const config = {
      get: vi.fn((key: string, fallback?: string) => {
        if (key === 'USE_STUB_SMS') return 'false';
        if (key === 'SMS_PROVIDER') return 'msg91';
        return fallback;
      }),
    } as unknown as ConfigService;

    expect(resolveSmsProvider(config, stub, msg91, twilio)).toBe(msg91);
  });

  it('selects Twilio when stub is off and SMS_PROVIDER=twilio', () => {
    const config = {
      get: vi.fn((key: string, fallback?: string) => {
        if (key === 'USE_STUB_SMS') return 'false';
        if (key === 'SMS_PROVIDER') return 'twilio';
        return fallback;
      }),
    } as unknown as ConfigService;

    expect(resolveSmsProvider(config, stub, msg91, twilio)).toBe(twilio);
  });
});

describe('NotificationService SMS fallback (Task 90)', () => {
  const customerId = '11111111-1111-4111-8111-111111111111';
  const partnerUserId = '22222222-2222-4222-8222-222222222222';
  const partnerId = '33333333-3333-4333-8333-333333333333';
  const deviceId = '44444444-4444-4444-8444-444444444444';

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
      sendPush: vi.fn().mockResolvedValue({
        success: false,
        messageId: '',
        errorCode: 'FCM_SEND_FAILED',
      }),
    };
    smsProvider = {
      sendSms: vi.fn().mockResolvedValue({ success: true, messageId: 'sms_1' }),
    };
    deviceRepository = {
      find: vi.fn().mockResolvedValue([
        { id: deviceId, userId: partnerUserId, pushToken: 'bad_token' },
      ]),
    };
    partnerRepository = {
      find: vi.fn().mockResolvedValue([{ id: partnerId, userId: partnerUserId }]),
      findOne: vi.fn().mockResolvedValue({ id: partnerId, userId: partnerUserId }),
    };
    userRepository = {
      find: vi.fn().mockResolvedValue([
        { id: partnerUserId, phoneE164: '+919999900010', timezone: 'Asia/Kolkata' },
        { id: customerId, phoneE164: '+919999900001', timezone: 'Asia/Kolkata' },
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

  it('retries push once then SMS-fallbacks for new_lead (lead.routed)', async () => {
    await service.onLeadRouted({
      leadId: 'lead-sms-1',
      categoryId: 'cat-1',
      partnerIds: [partnerId],
      correlationId: 'corr-1',
    });

    expect(pushProvider.sendPush).toHaveBeenCalledTimes(2);
    expect(smsProvider.sendSms).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '+919999900010',
        message: expect.stringContaining('New lead'),
      }),
    );
  });

  it('SMS-fallbacks partner_arrived only to the customer after push failure', async () => {
    deviceRepository.find = vi.fn().mockResolvedValue([
      { id: deviceId, userId: customerId, pushToken: 'bad_token' },
      { id: 'dev-partner', userId: partnerUserId, pushToken: 'bad_token' },
    ]);

    await service.onBookingStatusChanged({
      bookingId: 'booking-arrived-1',
      customerId,
      partnerId,
      fromState: 'EN_ROUTE',
      toState: 'ARRIVED',
      correlationId: 'corr-arrived',
    });

    expect(pushProvider.sendPush).toHaveBeenCalled();
    expect(smsProvider.sendSms).toHaveBeenCalledTimes(1);
    expect(smsProvider.sendSms).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '+919999900001',
        message: expect.stringContaining('arrived'),
      }),
    );
  });

  it('does not SMS-fallback non-critical booking updates', async () => {
    await service.onBookingStatusChanged({
      bookingId: 'booking-confirmed-1',
      customerId,
      partnerId,
      fromState: 'PENDING',
      toState: 'CONFIRMED',
      correlationId: 'corr-confirmed',
    });

    expect(smsProvider.sendSms).not.toHaveBeenCalled();
  });

  it('sends SMS when user has no push token for new_lead', async () => {
    deviceRepository.find = vi.fn().mockResolvedValue([]);

    const result = await service.notifyForTest({
      eventType: 'lead.routed',
      entityId: 'lead-no-token',
      recipients: [{ userId: partnerUserId, partnerId }],
      title: 'New lead',
      body: 'Available',
      urgency: 'urgent',
      smsFallback: {
        kind: 'new_lead',
        message: 'Local Crew: New lead available.',
        recipientUserIds: [partnerUserId],
      },
    });

    expect(result.sent).toBe(0);
    expect(result.smsSent).toBe(1);
    expect(smsProvider.sendSms).toHaveBeenCalledTimes(1);
  });

  it('skips SMS when push eventually succeeds', async () => {
    pushProvider.sendPush = vi
      .fn()
      .mockResolvedValueOnce({ success: false, messageId: '', errorCode: 'TEMP' })
      .mockResolvedValueOnce({ success: true, messageId: 'ok' });

    await service.onLeadRouted({
      leadId: 'lead-retry-ok',
      categoryId: 'cat-1',
      partnerIds: [partnerId],
      correlationId: 'corr-retry',
    });

    expect(pushProvider.sendPush).toHaveBeenCalledTimes(2);
    expect(smsProvider.sendSms).not.toHaveBeenCalled();
  });
});
