import { Injectable, Logger } from '@nestjs/common';
import {
  DrivingLicenseInput,
  DrivingLicenseProvider,
  DrivingLicenseVerificationResult,
} from './driving-license.provider.interface';

/** Phase 1 fixture expiry far enough in the future for stub flows. */
export const STUB_DL_VALID_UNTIL = new Date('2030-12-31T00:00:00.000Z');
export const STUB_DL_LICENSE_CLASS = ['LMV', 'MCWG'];
export const STUB_DL_VEHICLE_CATEGORIES = ['LMV', 'MCWG'];

@Injectable()
export class StubDrivingLicenseProvider implements DrivingLicenseProvider {
  private readonly logger = new Logger('StubDrivingLicenseProvider');

  async verify(input: DrivingLicenseInput): Promise<DrivingLicenseVerificationResult> {
    this.logger.warn(
      `[DL STUB] verify license=${input.licenseNumber} state=${input.stateCode} name=${input.name}`,
    );
    return {
      verified: true,
      licenseClass: [...STUB_DL_LICENSE_CLASS],
      validUntil: new Date(STUB_DL_VALID_UNTIL),
      vehicleCategories: [...STUB_DL_VEHICLE_CATEGORIES],
      verifiedAt: new Date(),
    };
  }
}
