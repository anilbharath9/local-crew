/**
 * Regulated payment gateway adapter (Req 40.1, 63.3).
 * Real Razorpay/Juspay replaces the stub in later phases.
 */
export interface CreatePaymentOrderInput {
  bookingId: string;
  customerId: string;
  amountPaise: number;
  currency: string;
  idempotencyKey?: string | null;
}

export interface CreatePaymentOrderResult {
  gatewayOrderId: string;
  /**
   * Phase 1 stub may auto-mark captured with no real charge (Req 63.3).
   * Real gateways return false and rely on webhooks.
   */
  autoCaptured: boolean;
}

export interface PaymentWebhookEvent {
  gatewayOrderId: string;
  eventType: 'payment.captured' | 'payment.failed' | 'payment.authorized';
  rawPayload: Record<string, unknown>;
}

export interface PaymentGateway {
  createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult>;
  /** Phase 1 stub: always returns true. Real gateway verifies HMAC/signature. */
  verifyWebhookSignature(
    rawBody: string | Record<string, unknown>,
    signature: string | undefined,
  ): boolean;
  parseWebhookEvent(payload: Record<string, unknown>): PaymentWebhookEvent;
}

export const PAYMENT_GATEWAY = 'PAYMENT_GATEWAY';
