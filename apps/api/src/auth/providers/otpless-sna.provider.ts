import { Injectable, Logger } from '@nestjs/common';
import { SnaProvider, SnaInitiateResult, SnaVerifyResult } from './sna.provider.interface';

/**
 * Phase 1 OTPless SNA stub (Req 2.6, 63.3).
 * Always returns { supported: false } so AuthService transparently falls back to SMS OTP.
 */
@Injectable()
export class OTPlessSnaProvider implements SnaProvider {
  private readonly logger = new Logger('OTPlessSnaProvider');

  async initiate(phoneE164: string): Promise<SnaInitiateResult> {
    this.logger.debug(`[SNA STUB] initiate called for ${phoneE164} -> supported: false`);
    return {
      supported: false,
      reason: 'Phase 1 SNA stub — falling back to SMS OTP',
    };
  }

  async verify(_token: string, _state?: string): Promise<SnaVerifyResult> {
    this.logger.debug('[SNA STUB] verify called -> verified: false');
    return {
      verified: false,
      reason: 'Phase 1 SNA stub — falling back to SMS OTP',
    };
  }
}
