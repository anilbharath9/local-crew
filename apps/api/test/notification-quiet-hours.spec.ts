import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isWithinQuietHours,
  localHourInTimezone,
  parseQuietHoursConfig,
  shouldSendNotification,
} from '../src/notification/notification-quiet-hours';
import {
  sanitizePushPreview,
  stripSensitiveNotificationData,
} from '../src/notification/notification-privacy';
import { NotificationDedupStore } from '../src/notification/notification-dedup.store';
import { NotificationService } from '../src/notification/notification.service';
import { PushProvider } from '../src/notification/providers/push.provider.interface';

describe('Quiet hours helpers (Task 91)', () => {
  const config = parseQuietHoursConfig({
    start: '22',
    end: '8',
    timezone: 'Asia/Kolkata',
  });

  it('parses configurable quiet hours with IST defaults', () => {
    expect(parseQuietHoursConfig({})).toEqual({
      startHour: 22,
      endHour: 8,
      defaultTimezone: 'Asia/Kolkata',
    });
  });

  it('treats overnight window 22–08 as quiet', () => {
    expect(isWithinQuietHours(22, config)).toBe(true);
    expect(isWithinQuietHours(23, config)).toBe(true);
    expect(isWithinQuietHours(0, config)).toBe(true);
    expect(isWithinQuietHours(7, config)).toBe(true);
    expect(isWithinQuietHours(8, config)).toBe(false);
    expect(isWithinQuietHours(15, config)).toBe(false);
  });

  it('allows urgent notifications during quiet hours', () => {
    // 23:30 IST ≈ use a fixed UTC instant that is evening in Kolkata
    const quietEvening = new Date('2026-11-27T18:00:00.000Z'); // 23:30 IST
    expect(
      shouldSendNotification({
        urgency: 'urgent',
        recipientTimezone: 'Asia/Kolkata',
        now: quietEvening,
        config,
      }),
    ).toBe(true);
  });

  it('suppresses non-urgent notifications during quiet hours', () => {
    const quietEvening = new Date('2026-11-27T18:00:00.000Z'); // 23:30 IST
    expect(
      shouldSendNotification({
        urgency: 'normal',
        recipientTimezone: 'Asia/Kolkata',
        now: quietEvening,
        config,
      }),
    ).toBe(false);
  });

  it('resolves local hour in recipient timezone', () => {
    const noonUtc = new Date('2026-11-27T06:30:00.000Z'); // 12:00 IST
    expect(localHourInTimezone('Asia/Kolkata', noonUtc)).toBe(12);
  });
});

describe('Notification privacy (Task 91)', () => {
  it('strips health, home address, and government ID fields from push data', () => {
    const cleaned = stripSensitiveNotificationData({
      eventType: 'lead.status_changed',
      leadId: 'lead-1',
      address: '12 MG Road',
      healthDetails: 'diabetes',
      aadhaar: 'XXXX',
      toState: 'ROUTED',
    });

    expect(cleaned).toEqual({
      eventType: 'lead.status_changed',
      leadId: 'lead-1',
      toState: 'ROUTED',
    });
  });

  it('uses generic locked-screen titles and bodies', () => {
    const preview = sanitizePushPreview({
      eventType: 'lead.status_changed',
      title: 'Lead update for Anil at 12 MG Road with Aadhaar XXXX',
      body: 'Patient needs stretcher at home',
      data: {
        address: '12 MG Road',
        toState: 'ACCEPTED',
      },
    });

    expect(preview.title).toBe('Lead update');
    expect(preview.body).toBe('Open the app for details.');
    expect(preview.data).toEqual({ toState: 'ACCEPTED' });
  });
});

describe('NotificationService quiet hours + privacy (Task 91)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const deviceId = '44444444-4444-4444-8444-444444444444';

  let pushProvider: PushProvider;
  let smsProvider: { sendSms: ReturnType<typeof vi.fn> };
  let service: NotificationService;

  beforeEach(() => {
    pushProvider = {
      sendPush: vi.fn().mockResolvedValue({ success: true, messageId: 'msg_1' }),
    };
    smsProvider = {
      sendSms: vi.fn().mockResolvedValue({ success: true, messageId: 'sms_1' }),
    };
    service = new NotificationService(
      pushProvider,
      smsProvider as any,
      {
        find: vi.fn().mockResolvedValue([
          { id: deviceId, userId, pushToken: 'fcm_token' },
        ]),
      } as any,
      { find: vi.fn(), findOne: vi.fn() } as any,
      {
        find: vi.fn().mockResolvedValue([
          { id: userId, phoneE164: '+919999900001', timezone: 'Asia/Kolkata' },
        ]),
      } as any,
      new NotificationDedupStore(),
      {
        get: vi.fn((key: string) => {
          if (key === 'QUIET_HOURS_START') return '22';
          if (key === 'QUIET_HOURS_END') return '8';
          if (key === 'QUIET_HOURS_TIMEZONE') return 'Asia/Kolkata';
          return undefined;
        }),
      } as any,
    );
  });

  it('suppresses non-urgent push during quiet hours', async () => {
    const result = await service.notifyForTest({
      eventType: 'lead.status_changed',
      entityId: 'lead-quiet',
      recipients: [{ userId }],
      title: 'Lead update',
      body: 'Status changed',
      urgency: 'normal',
      now: new Date('2026-11-27T18:00:00.000Z'), // 23:30 IST
    });

    expect(result.quietHoursSuppressed).toBe(1);
    expect(result.sent).toBe(0);
    expect(pushProvider.sendPush).not.toHaveBeenCalled();
  });

  it('still sends urgent new-lead during quiet hours', async () => {
    const result = await service.notifyForTest({
      eventType: 'lead.routed',
      entityId: 'lead-urgent',
      recipients: [{ userId }],
      title: 'New lead',
      body: 'Available',
      urgency: 'urgent',
      now: new Date('2026-11-27T18:00:00.000Z'),
    });

    expect(result.quietHoursSuppressed).toBe(0);
    expect(result.sent).toBe(1);
  });

  it('sanitizes sensitive fields before push send', async () => {
    await service.notifyForTest({
      eventType: 'booking.status_changed',
      entityId: 'booking-privacy',
      recipients: [{ userId }],
      title: 'Booking update',
      body: 'Go to 12 MG Road',
      urgency: 'urgent',
      now: new Date('2026-11-27T06:30:00.000Z'), // daytime IST
      data: {
        bookingId: 'booking-privacy',
        address: '12 MG Road',
        aadhaar: '9999',
        toState: 'CONFIRMED',
      },
    });

    expect(pushProvider.sendPush).toHaveBeenCalledWith(
      expect.objectContaining({
        notification: expect.objectContaining({
          title: 'Booking update',
          body: 'Open the app for details.',
          data: expect.objectContaining({
            bookingId: 'booking-privacy',
            toState: 'CONFIRMED',
          }),
        }),
      }),
    );
    const sentData = (pushProvider.sendPush as any).mock.calls[0][0].notification
      .data as Record<string, string>;
    expect(sentData.address).toBeUndefined();
    expect(sentData.aadhaar).toBeUndefined();
  });
});
