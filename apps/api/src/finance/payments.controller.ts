import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { CancelMandateDto } from './dto/cancel-mandate.dto';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { FinanceService } from './finance.service';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly financeService: FinanceService) {}

  @Post('create')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Create in-app gateway payment intent (Phase 1 stub auto-captures)',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 201, description: 'Payment intent created / captured via stub' })
  @ApiResponse({ status: 403, description: 'Not the booking customer' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async createPayment(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') idempotencyHeader?: string,
  ) {
    const idempotencyKey = dto.idempotencyKey ?? idempotencyHeader;
    return this.financeService.createPayment(req.user.userId, {
      ...dto,
      idempotencyKey,
    });
  }

  @Post('mandate/cancel')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      'Cancel UPI e-Mandate for a recurring plan at any time (Req 40.6; Phase 1 stub)',
  })
  @ApiResponse({ status: 201, description: 'Mandate cancelled; plan mandate_id cleared' })
  @ApiResponse({ status: 403, description: 'Not the plan customer' })
  @ApiResponse({ status: 404, description: 'Mandate or plan not found' })
  async cancelMandate(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CancelMandateDto,
  ) {
    return this.financeService.cancelMandate(req.user.userId, dto);
  }

  @Post('webhook')
  @ApiOperation({
    summary:
      'Payment gateway webhook — signature verified; idempotent on gateway_order_id (Req 40.2)',
  })
  @ApiHeader({ name: 'x-razorpay-signature', required: false })
  @ApiResponse({ status: 201, description: 'Webhook processed (or duplicate acknowledged)' })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  async processWebhook(
    @Body() dto: PaymentWebhookDto,
    @Headers('x-razorpay-signature') signature?: string,
  ) {
    const payload = { ...dto } as Record<string, unknown>;
    return this.financeService.processPaymentWebhook(payload, signature);
  }
}
