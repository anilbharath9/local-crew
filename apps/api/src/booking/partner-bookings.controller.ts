import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BookingService } from './booking.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner/bookings')
export class PartnerBookingsController {
  constructor(private readonly bookingService: BookingService) {}

  @Get()
  @ApiOperation({
    summary: 'List active / recent jobs for the authenticated partner',
  })
  @ApiResponse({ status: 200, description: 'Partner job feed' })
  @ApiResponse({ status: 404, description: 'Partner profile not found' })
  async list(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.bookingService.listPartnerBookings(req.user.userId);
  }
}
