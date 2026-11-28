import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SmsProvider, SendSmsOptions } from './sms.provider.interface';

/**
 * Twilio SMS adapter (Task 90). Selected when USE_STUB_SMS=false and SMS_PROVIDER=twilio.
 */
@Injectable()
export class TwilioSmsProvider implements SmsProvider {
  private readonly logger = new Logger('TwilioSmsProvider');

  constructor(private readonly config: ConfigService) {}

  async sendSms(options: SendSmsOptions): Promise<{ success: boolean; messageId: string }> {
    const accountSid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.config.get<string>('TWILIO_AUTH_TOKEN');
    const from = this.config.get<string>('TWILIO_FROM_NUMBER');

    if (!accountSid || !authToken || !from) {
      this.logger.error('TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER required');
      return { success: false, messageId: '' };
    }

    const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
    const credentials = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const form = new URLSearchParams({
      To: options.to,
      From: from,
      Body: options.message,
    });

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        sid?: string;
        message?: string;
        error_message?: string;
      };

      if (!response.ok) {
        this.logger.warn(
          `Twilio send failed status=${response.status} message=${payload.error_message ?? payload.message ?? 'unknown'}`,
        );
        return { success: false, messageId: '' };
      }

      return { success: true, messageId: payload.sid ?? `twilio_${Date.now()}` };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Twilio send exception: ${message}`);
      return { success: false, messageId: '' };
    }
  }
}
