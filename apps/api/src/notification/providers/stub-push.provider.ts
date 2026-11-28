import { Injectable, Logger } from '@nestjs/common';
import {
  PushProvider,
  SendPushOptions,
  SendPushResult,
} from './push.provider.interface';

@Injectable()
export class StubPushProvider implements PushProvider {
  private readonly logger = new Logger('StubPushProvider');

  async sendPush(options: SendPushOptions): Promise<SendPushResult> {
    const messageId = `stub_push_${Date.now()}`;
    this.logger.warn(
      `[PUSH STUB] token=${options.token.slice(0, 12)}… title="${options.notification.title}" body="${options.notification.body}"`,
    );
    return { success: true, messageId };
  }
}
