export interface DrivingLicenseInput {
  licenseNumber: string;
  /** YYYY-MM-DD */
  dob: string;
  name: string;
  stateCode: string;
}

export interface DrivingLicenseVerificationResult {
  verified: boolean;
  licenseClass: string[];
  validUntil: Date;
  vehicleCategories: string[];
  verifiedAt: Date;
}

/**
 * Driving license verification adapter (Req 35.3 / 63.3).
 * Real DL API replaces the stub in later phases.
 */
export interface DrivingLicenseProvider {
  verify(input: DrivingLicenseInput): Promise<DrivingLicenseVerificationResult>;
}

export const DRIVING_LICENSE_PROVIDER = 'DRIVING_LICENSE_PROVIDER';
