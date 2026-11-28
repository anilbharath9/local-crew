export interface DigiLockerAadhaarResult {
  /** Aadhaar-verified full name from DigiLocker */
  name: string;
  /** Document URI / downloadable reference */
  documentUri: string;
  /** DigiLocker document URI reference stored on verification_documents */
  digilockerReference: string;
}

/**
 * DigiLocker Aadhaar retrieval adapter (Req 14.6 / 63.3).
 * Real DigiLocker + Cashfree SDK replaces the stub in later phases.
 */
export interface DigiLockerProvider {
  retrieveAadhaar(partnerId: string): Promise<DigiLockerAadhaarResult>;
}

export const DIGILOCKER_PROVIDER = 'DIGILOCKER_PROVIDER';
