export interface PushNotificationPayload {
  title: string;
  body: string;
  /** Opaque data keys only — never include health, address, or government ID fields. */
  data?: Record<string, string>;
}

export interface SendPushOptions {
  token: string;
  notification: PushNotificationPayload;
}

export interface SendPushResult {
  success: boolean;
  messageId: string;
  errorCode?: string;
}

export interface PushProvider {
  sendPush(options: SendPushOptions): Promise<SendPushResult>;
}

export const PUSH_PROVIDER = 'PUSH_PROVIDER';
