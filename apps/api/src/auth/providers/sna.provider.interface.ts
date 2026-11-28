export interface SnaInitiateResult {
  supported: boolean;
  redirectUrl?: string;
  state?: string;
  reason?: string;
}

export interface SnaVerifyResult {
  verified: boolean;
  phoneE164?: string;
  reason?: string;
}

export interface SnaProvider {
  initiate(phoneE164: string): Promise<SnaInitiateResult>;
  verify(token: string, state?: string): Promise<SnaVerifyResult>;
}

export const SNA_PROVIDER = 'SNA_PROVIDER';
