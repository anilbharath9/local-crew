import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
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
import { UpdatePartnerAvailabilityDto } from './dto/partner-availability.dto';
import { PartnerAvailabilityService } from './partner-availability.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner/availability')
export class PartnerAvailabilityController {
  constructor(private readonly partnerAvailabilityService: PartnerAvailabilityService) {}

  @Get()
  @ApiOperation({
    summary: 'Get partner availability settings (hours, vacation, locality, accepting jobs)',
  })
  @ApiResponse({ status: 200, description: 'Availability settings' })
  async get(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.partnerAvailabilityService.getAvailability(req.user.userId);
  }

  @Put()
  @ApiOperation({
    summary: 'Update accepting-jobs toggle, working hours, vacations, and locality/radius',
  })
  @ApiResponse({ status: 200, description: 'Availability updated' })
  async put(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: UpdatePartnerAvailabilityDto,
  ) {
    return this.partnerAvailabilityService.updateAvailability(req.user.userId, dto);
  }
}
