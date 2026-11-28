import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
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
import {
  AdjustWorkSessionDto,
  AssignStaffDto,
  CreateBookingDto,
  StartWorkSessionDto,
  StopWorkSessionDto,
  TransitionBookingDto,
  UploadCompletionProofDto,
  VerifyArrivalDto,
} from './dto/booking.dto';
import { DeclarePaymentDto } from '../finance/dto/declare-payment.dto';
import { FinanceService } from '../finance/finance.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BookingService } from './booking.service';

@ApiTags('Bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly financeService: FinanceService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a booking with frozen rate/identity snapshots' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 201, description: 'Booking created in REQUESTED state' })
  @ApiResponse({ status: 409, description: 'Duplicate request with different payload' })
  async createBooking(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CreateBookingDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingService.createBooking(req.user.userId, dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: 'List bookings for the authenticated customer' })
  @ApiResponse({ status: 200, description: 'Customer booking feed with payment status labels' })
  async listMyBookings(@Req() req: Request & { user: AuthenticatedUser }) {
    const bookings = await this.bookingService.listCustomerBookings(req.user.userId);
    return Promise.all(
      bookings.map(async (booking) => {
        const paymentStatus = await this.financeService.getBookingPaymentStatus(booking.id);
        return { ...booking, paymentStatus };
      }),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get booking details by ID' })
  @ApiResponse({ status: 200, description: 'Booking details with status events' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async getBooking(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
  ) {
    const booking = await this.bookingService.getBooking(id, {
      userId: req.user.userId,
      role: req.user.role,
    });
    const paymentStatus = await this.financeService.getBookingPaymentStatus(id);
    return { ...booking, paymentStatus };
  }

  @Post(':id/payments/declare')
  @UseGuards(RolesGuard)
  @Roles('partner')
  @ApiOperation({
    summary:
      'Partner declares cash/offline payment as self-reported declared_paid (Req 20.2, 40.5)',
  })
  @ApiResponse({
    status: 201,
    description:
      'Declared payment recorded; ledger entry is self-reported only — not gateway-confirmed',
  })
  @ApiResponse({ status: 403, description: 'Requires partner role for this booking' })
  @ApiResponse({ status: 409, description: 'Duplicate declare or gateway already confirmed' })
  async declarePayment(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: DeclarePaymentDto,
  ) {
    return this.financeService.recordDeclaredPayment(req.user.userId, id, dto);
  }

  @Get(':id/invoice')
  @ApiOperation({
    summary:
      'Invoice JSON for on-device PDF generation (Expo Print); cash shows declared-paid wording (Req 20.6, 40.5)',
  })
  @ApiResponse({ status: 200, description: 'Structured Invoice payload' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiResponse({ status: 409, description: 'Booking not yet eligible for invoice' })
  async getInvoice(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
  ) {
    await this.bookingService.getBooking(id, {
      userId: req.user.userId,
      role: req.user.role,
    });
    return this.financeService.getBookingInvoice(id);
  }

  @Post(':id/transitions')
  @ApiOperation({ summary: 'Transition booking state enforcing BOOKING_TRANSITIONS' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 201, description: 'Booking transitioned and status event recorded' })
  @ApiResponse({ status: 409, description: 'Illegal transition or missing completion proof' })
  async transitionBooking(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: TransitionBookingDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingService.transitionBooking(id, dto, {
      actorId: req.user.userId,
      actorType: req.user.role,
      source: req.user.role,
      idempotencyKey,
    });
  }

  @Post(':id/assignments')
  @ApiOperation({
    summary:
      'Assign staff to a booking; multi-worker agents fall back to another free worker if preferred is reserved',
  })
  @ApiResponse({ status: 201, description: 'Staff reserved and booking assignments created' })
  @ApiResponse({ status: 409, description: 'No free workers remain for the requested window' })
  async assignStaff(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: AssignStaffDto,
  ) {
    return this.bookingService.assignStaff(id, dto, {
      actorId: req.user.userId,
      actorType: req.user.role,
      source: req.user.role,
    });
  }

  @Post(':id/work-sessions')
  @ApiOperation({ summary: 'Start a work session timer (manual or auto_consent)' })
  @ApiResponse({ status: 201, description: 'Work session started' })
  @ApiResponse({ status: 403, description: 'auto_consent without prior partner consent' })
  @ApiResponse({ status: 409, description: 'Illegal booking state or session already active' })
  async startWorkSession(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: StartWorkSessionDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingService.startWorkSession(id, dto, {
      actorId: req.user.userId,
      actorType: req.user.role,
      source: req.user.role,
      idempotencyKey,
    });
  }

  @Put(':id/work-sessions/:sessionId/stop')
  @ApiOperation({ summary: 'Stop a work session and compute duration_seconds' })
  @ApiResponse({ status: 200, description: 'Work session stopped with duration' })
  @ApiResponse({ status: 404, description: 'Work session not found' })
  @ApiResponse({ status: 409, description: 'Session already stopped' })
  async stopWorkSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: StopWorkSessionDto,
  ) {
    return this.bookingService.stopWorkSession(id, sessionId, dto);
  }

  @Post(':id/work-sessions/:sessionId/adjustments')
  @ApiOperation({
    summary: 'Supervisor time adjustment with mandatory reason (audit trail)',
  })
  @ApiResponse({ status: 201, description: 'Duration corrected; original preserved in audit row' })
  @ApiResponse({ status: 400, description: 'Reason required' })
  async adjustWorkSession(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: AdjustWorkSessionDto,
  ) {
    return this.bookingService.adjustWorkSessionDuration(
      id,
      sessionId,
      dto,
      req.user.userId,
    );
  }

  @Get(':id/arrival-qr')
  @ApiOperation({
    summary: 'Generate one-time arrival QR token + 3-digit shareable code (15-minute TTL)',
  })
  @ApiResponse({
    status: 200,
    description: 'Raw qrToken, arrivalCode, and expiresAt for customer display / sharing',
  })
  @ApiResponse({ status: 409, description: 'Booking not eligible or token already used' })
  async generateArrivalQr(@Param('id') id: string) {
    return this.bookingService.generateArrivalQr(id);
  }

  @Post(':id/arrival-verify')
  @ApiOperation({
    summary:
      'Verify arrival via QR scan, 3-digit code, or manual identity override → ARRIVED',
  })
  @ApiResponse({ status: 201, description: 'Challenge consumed; booking is ARRIVED' })
  @ApiResponse({
    status: 409,
    description: 'Token/code invalid, expired, already used, or no active challenge',
  })
  async verifyArrival(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: VerifyArrivalDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingService.verifyArrival(id, dto, {
      actorId: req.user.userId,
      actorType: req.user.role,
      source: req.user.role,
      idempotencyKey,
    });
  }

  @Post(':id/completion-proof')
  @ApiOperation({
    summary: 'Upload completion proof metadata (image URL + storage key)',
  })
  @ApiResponse({ status: 201, description: 'partner_completion_proofs row created' })
  @ApiResponse({ status: 409, description: 'Booking not in a state that accepts proofs' })
  async uploadCompletionProof(
    @Param('id') id: string,
    @Body() dto: UploadCompletionProofDto,
  ) {
    return this.bookingService.addCompletionProof(id, dto);
  }
}
