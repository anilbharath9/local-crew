import { Injectable, Logger } from '@nestjs/common';
import {
  BankVerificationInput,
  BankVerificationProvider,
  PennyDropResult,
} from './bank-verification.provider.interface';

/** Phase 1 fixture account holder name (Req 63.3). */
export const STUB_BANK_ACCOUNT_HOLDER_NAME = 'DEMO User';

@Injectable()
export class StubBankVerificationProvider implements BankVerificationProvider {
  private readonly logger = new Logger('StubBankVerificationProvider');

  async verify(input: BankVerificationInput): Promise<PennyDropResult> {
    this.logger.warn(
      `[BANK STUB] penny-drop partnerId=${input.partnerId} ifsc=${input.ifsc} account=***${input.accountNumber.slice(-4)}`,
    );
    return {
      accountHolderName: STUB_BANK_ACCOUNT_HOLDER_NAME,
      verified: true,
    };
  }
}
