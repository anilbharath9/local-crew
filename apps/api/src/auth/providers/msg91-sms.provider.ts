import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SmsProvider, SendSmsOptions } from './sms.provider.interface';

/**
 * MSG91 SMS adapter (Task 90). Selected when USE_STUB_SMS=false and SMS_PROVIDER=msg91.
 */
@Injectable()
export class Msg91SmsProvider implements SmsProvider {
  private readonly logger = new Logger('Msg91SmsProvider');

  constructor(private readonly config: ConfigService) {}

  async sendSms(options: SendSmsOptions): Promise<{ success: boolean; messageId: string }> {
    const authKey = this.config.get<string>('MSG91_AUTH_KEY');
    const senderId = this.config.get<string>('MSG91_SENDER_ID', 'LOCALC');
    const templateId = this.config.get<string>('MSG91_TEMPLATE_ID');

    if (!authKey) {
      this.logger.error('MSG91_AUTH_KEY is not configured');
      return { success: false, messageId: '' };
    }

    const mobile = options.to.replace(/^\+/, '');
    const body: Record<string, unknown> = {
      sender: senderId,
      route: '4',
      country: '91',
      sms: [{ message: options.message, to: [mobile] }],
    };
    if (templateId) {
      body.template_id = templateId;
    }

    try {
      const response = await fetch('https://api.msg91.com/api/v2/sendsms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authkey: authKey,
        },
        body: JSON.stringify(body),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        type?: string;
        message?: string;
        request_id?: string;
      };

      if (!response.ok || payload.type === 'error') {
        this.logger.warn(
          `MSG91 send failed status=${response.status} message=${payload.message ?? 'unknown'}`,
        );
        return { success: false, messageId: '' };
      }

      const messageId = payload.request_id ?? `msg91_${Date.now()}`;
      return { success: true, messageId };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`MSG91 send exception: ${message}`);
      return { success: false, messageId: '' };
    }
  }
}
