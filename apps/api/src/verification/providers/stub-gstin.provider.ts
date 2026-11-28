import { Injectable, Logger } from '@nestjs/common';
import {
  GstinVerificationInput,
  GstinVerificationProvider,
  GstinVerificationResult,
} from './gstin.provider.interface';

@Injectable()
export class StubGstinVerificationProvider implements GstinVerificationProvider {
  private readonly logger = new Logger('StubGstinVerificationProvider');

  async verify(input: GstinVerificationInput): Promise<GstinVerificationResult> {
    this.logger.warn(
      `[GSTIN STUB] verify type=${input.evidenceType} partnerId=${input.partnerId} value=${input.value}`,
    );
    return { valid: true };
  }
}
