import { ConflictException } from '@nestjs/common';
import { ErrorCodes } from '@localcrew/shared-types';
import * as crypto from 'crypto';

/**
 * 409 RESERVATION_CONFLICT — overlapping held/confirmed window for a resource (Req 11.1).
 */
export class ReservationConflictError extends ConflictException {
  constructor(
    conflicts: Array<Record<string, unknown>>,
    correlationId: string = crypto.randomUUID(),
  ) {
    super({
      code: ErrorCodes.RESERVATION_CONFLICT,
      message: 'Resource reservation conflicts with an existing booking window',
      correlationId,
      details: { conflicts },
    });
  }
}
