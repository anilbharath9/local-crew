export interface BankVerificationInput {
  accountNumber: string;
  ifsc: string;
  partnerId: string;
}

export interface PennyDropResult {
  accountHolderName: string;
  verified: boolean;
}

/**
 * Penny-drop bank account verification adapter (Req 20.5 / 63.3).
 * Real bank verification API replaces the stub in later phases.
 */
export interface BankVerificationProvider {
  verify(input: BankVerificationInput): Promise<PennyDropResult>;
}

export const BANK_VERIFICATION_PROVIDER = 'BANK_VERIFICATION_PROVIDER';
