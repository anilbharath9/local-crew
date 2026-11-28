export interface SendSmsOptions {
  to: string;
  message: string;
}

export interface SmsProvider {
  sendSms(options: SendSmsOptions): Promise<{ success: boolean; messageId: string }>;
}

export const SMS_PROVIDER = 'SMS_PROVIDER';
