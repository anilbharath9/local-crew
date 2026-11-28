import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UpdateDutyDto } from './dto/duty.dto';
import { DutyService } from './duty.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner')
export class DutyController {
  constructor(private readonly dutyService: DutyService) {}

  @Get('duty')
  @ApiOperation({ summary: 'Get current On Duty / Off Duty status' })
  @ApiResponse({ status: 200, description: 'Current duty status' })
  @ApiResponse({ status: 404, description: 'Partner not found' })
  async getDuty(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.dutyService.getDutyStatus(req.user.userId);
  }

  @Put('duty')
  @ApiOperation({
    summary: 'Toggle partner On Duty / Off Duty and write partner_duty_sessions',
  })
  @ApiResponse({ status: 200, description: 'Duty state updated' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 404, description: 'Partner not found' })
  async updateDuty(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: UpdateDutyDto,
  ) {
    return this.dutyService.updateDuty(req.user.userId, dto);
  }
}
