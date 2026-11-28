import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { App, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';
import {
  PushProvider,
  SendPushOptions,
  SendPushResult,
} from './push.provider.interface';

/**
 * FCM delivery via firebase-admin (Task 89 / Req 44.1–44.2).
 * Initialized from FIREBASE_SERVICE_ACCOUNT_JSON or application default credentials.
 */
@Injectable()
export class FcmPushProvider implements PushProvider, OnModuleInit {
  private readonly logger = new Logger('FcmPushProvider');
  private messaging: Messaging | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    try {
      const app = this.ensureApp();
      this.messaging = getMessaging(app);
      this.logger.log('FCM push provider initialized');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`FCM init failed — push sends will return failure: ${message}`);
      this.messaging = null;
    }
  }

  async sendPush(options: SendPushOptions): Promise<SendPushResult> {
    if (!this.messaging) {
      return {
        success: false,
        messageId: '',
        errorCode: 'FCM_NOT_INITIALIZED',
      };
    }

    try {
      const messageId = await this.messaging.send({
        token: options.token,
        notification: {
          title: options.notification.title,
          body: options.notification.body,
        },
        data: options.notification.data,
      });
      return { success: true, messageId };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const errorCode =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof (error as { code: unknown }).code === 'string'
          ? (error as { code: string }).code
          : 'FCM_SEND_FAILED';
      this.logger.warn(`FCM send failed: ${errorCode} ${message}`);
      return { success: false, messageId: '', errorCode };
    }
  }

  private ensureApp(): App {
    const existing = getApps()[0];
    if (existing) {
      return existing;
    }

    const json = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_JSON');
    if (json) {
      return initializeApp({
        credential: cert(JSON.parse(json) as Parameters<typeof cert>[0]),
      });
    }

    return initializeApp();
  }
}
