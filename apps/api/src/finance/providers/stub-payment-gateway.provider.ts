import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  CreatePaymentOrderInput,
  CreatePaymentOrderResult,
  PaymentGateway,
  PaymentWebhookEvent,
} from './payment-gateway.provider.interface';

/**
 * Phase 1 stub (Req 63.3): records intents without real charges.
 * Auto-captures so local/dev flows complete without a live Razorpay account.
 */
@Injectable()
export class StubPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(StubPaymentGateway.name);

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    const gatewayOrderId = `stub_order_${crypto.randomUUID()}`;
    this.logger.debug(
      `[PAYMENT STUB] createOrder booking=${input.bookingId} amountPaise=${input.amountPaise} → ${gatewayOrderId} (auto-captured, no charge)`,
    );
    return {
      gatewayOrderId,
      autoCaptured: true,
    };
  }

  verifyWebhookSignature(
    _rawBody: string | Record<string, unknown>,
    _signature: string | undefined,
  ): boolean {
    // Phase 1: always-valid signature (Req 40.2 stub)
    return true;
  }

  parseWebhookEvent(payload: Record<string, unknown>): PaymentWebhookEvent {
    const nested = payload.payload as
      | { order?: { entity?: { id?: string } } }
      | undefined;
    const gatewayOrderId =
      (typeof payload.gateway_order_id === 'string' && payload.gateway_order_id) ||
      (typeof payload.gatewayOrderId === 'string' && payload.gatewayOrderId) ||
      (typeof nested?.order?.entity?.id === 'string' ? nested.order.entity.id : null);

    if (!gatewayOrderId) {
      throw new Error('Webhook payload missing gateway_order_id');
    }

    const eventRaw =
      (typeof payload.event === 'string' && payload.event) ||
      (typeof payload.eventType === 'string' && payload.eventType) ||
      'payment.captured';

    let eventType: PaymentWebhookEvent['eventType'] = 'payment.captured';
    if (eventRaw === 'payment.failed') eventType = 'payment.failed';
    else if (eventRaw === 'payment.authorized') eventType = 'payment.authorized';

    return {
      gatewayOrderId,
      eventType,
      rawPayload: payload,
    };
  }
}
