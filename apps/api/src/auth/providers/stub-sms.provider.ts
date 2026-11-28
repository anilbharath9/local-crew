import { Injectable, Logger } from '@nestjs/common';
import { SmsProvider, SendSmsOptions } from './sms.provider.interface';

@Injectable()
export class StubSmsProvider implements SmsProvider {
  private readonly logger = new Logger('StubSmsProvider');

  async sendSms(options: SendSmsOptions): Promise<{ success: boolean; messageId: string }> {
    const messageId = `stub_msg_${Date.now()}`;
    this.logger.warn(`[SMS STUB] To: ${options.to} | Message: ${options.message}`);
    return {
      success: true,
      messageId,
    };
  }
}
