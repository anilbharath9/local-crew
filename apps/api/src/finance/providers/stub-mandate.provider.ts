import { Injectable, Logger } from '@nestjs/common';
import {
  MandateProvider,
  RegisterMandateInput,
  RegisterMandateResult,
  STUB_MANDATE_ID,
} from './mandate-provider.interface';

/**
 * Phase 1 stub (Req 40.6 / 63.3): returns a fixture mandate_id with no real UPI flow.
 */
@Injectable()
export class StubMandateProvider implements MandateProvider {
  private readonly logger = new Logger(StubMandateProvider.name);
  private readonly cancelled = new Set<string>();

  async register(input: RegisterMandateInput): Promise<RegisterMandateResult> {
    this.logger.debug(
      `[MANDATE STUB] register customer=${input.customerId} plan=${input.planId ?? 'n/a'} → ${STUB_MANDATE_ID}`,
    );
    this.cancelled.delete(STUB_MANDATE_ID);
    return { mandateId: STUB_MANDATE_ID };
  }

  async cancel(mandateId: string): Promise<void> {
    this.logger.debug(`[MANDATE STUB] cancel mandate=${mandateId}`);
    this.cancelled.add(mandateId);
  }

  /** Test helper: whether cancel was invoked for an id. */
  isCancelled(mandateId: string): boolean {
    return this.cancelled.has(mandateId);
  }
}
