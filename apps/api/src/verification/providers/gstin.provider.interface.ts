export interface GstinVerificationResult {
  valid: boolean;
}

export interface GstinVerificationInput {
  evidenceType: 'pan' | 'gstin';
  /** PAN or GSTIN number extracted from the submitted document */
  value: string;
  partnerId: string;
}

/**
 * PAN / GSTIN verification adapter for organization partners (Req 14.7 / 63.3).
 * Real issuing-authority APIs replace the stub in later phases.
 */
export interface GstinVerificationProvider {
  verify(input: GstinVerificationInput): Promise<GstinVerificationResult>;
}

export const GSTIN_VERIFICATION_PROVIDER = 'GSTIN_VERIFICATION_PROVIDER';
