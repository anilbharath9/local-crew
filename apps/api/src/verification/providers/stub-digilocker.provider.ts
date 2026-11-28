import { Injectable, Logger } from '@nestjs/common';
import {
  DigiLockerAadhaarResult,
  DigiLockerProvider,
} from './digilocker.provider.interface';

/** Phase 1 fixture name used by StubDigiLockerProvider (Req 63.3). */
export const STUB_AADHAAR_NAME = 'Demo Partner';

@Injectable()
export class StubDigiLockerProvider implements DigiLockerProvider {
  private readonly logger = new Logger('StubDigiLockerProvider');

  async retrieveAadhaar(partnerId: string): Promise<DigiLockerAadhaarResult> {
    const digilockerReference = `digilocker://aadhaar/${partnerId}`;
    const documentUri = `stub://digilocker/aadhaar/${partnerId}.pdf`;
    this.logger.warn(
      `[DIGILOCKER STUB] retrieveAadhaar partnerId=${partnerId} name=${STUB_AADHAAR_NAME}`,
    );
    return {
      name: STUB_AADHAAR_NAME,
      documentUri,
      digilockerReference,
    };
  }
}
