/**
 * UPI e-Mandate adapter for recurring booking autopay (Req 40.6).
 * Real Razorpay/Juspay replaces the stub in later phases.
 */

export interface RegisterMandateInput {
  customerId: string;
  /** Recurring plan id when already persisted. */
  planId?: string | null;
  partnerId?: string | null;
  cadence?: string | null;
  /** Optional max debit amount hint for the mandate (paise). */
  maxAmountPaise?: number | null;
}

export interface RegisterMandateResult {
  mandateId: string;
}

export interface MandateProvider {
  /** Register a new UPI e-Mandate; Phase 1 stub returns a fixture id. */
  register(input: RegisterMandateInput): Promise<RegisterMandateResult>;
  /** Cancel an existing mandate (customer may cancel at any time). */
  cancel(mandateId: string): Promise<void>;
}

export const MANDATE_PROVIDER = 'MANDATE_PROVIDER';

/** Fixed fixture mandate id returned by StubMandateProvider (Phase 1). */
export const STUB_MANDATE_ID = 'stub_mandate_fixture_001';
