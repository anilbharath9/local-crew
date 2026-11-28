import { ConfigService } from '@nestjs/config';
import { SmsProvider } from './sms.provider.interface';
import { StubSmsProvider } from './stub-sms.provider';
import { Msg91SmsProvider } from './msg91-sms.provider';
import { TwilioSmsProvider } from './twilio-sms.provider';

export type SmsProviderDriver = 'stub' | 'msg91' | 'twilio';

/** Resolve SMS adapter from env (Task 90). Default remains stub for local/dev. */
export function resolveSmsProvider(
  config: ConfigService,
  stub: StubSmsProvider,
  msg91: Msg91SmsProvider,
  twilio: TwilioSmsProvider,
): SmsProvider {
  const useStub = config.get<string>('USE_STUB_SMS', 'true') !== 'false';
  if (useStub) {
    return stub;
  }

  const driver = (config.get<string>('SMS_PROVIDER', 'msg91') ?? 'msg91').toLowerCase();
  if (driver === 'twilio') {
    return twilio;
  }
  return msg91;
}
