import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';

/**
 * Loose webhook envelope — gateway-specific shapes are normalized by PaymentGateway.parseWebhookEvent.
 */
export class PaymentWebhookDto {
  @ApiPropertyOptional({ description: 'Gateway order id (stub / simplified payload)' })
  @IsOptional()
  @IsString()
  gateway_order_id?: string;

  @ApiPropertyOptional({ description: 'Event name', example: 'payment.captured' })
  @IsOptional()
  @IsString()
  event?: string;

  @ApiPropertyOptional({
    description: 'Raw gateway payload object (Razorpay-style nested payload supported)',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}
