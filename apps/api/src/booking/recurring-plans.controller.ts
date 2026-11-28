import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CreateRecurringPlanDto,
  RescheduleRecurringPlanDto,
} from './dto/booking.dto';
import { BookingService } from './booking.service';

@ApiTags('Recurring Plans')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('recurring-plans')
export class RecurringPlansController {
  constructor(private readonly bookingService: BookingService) {}

  @Post()
  @ApiOperation({ summary: 'Create a recurring booking plan' })
  @ApiResponse({ status: 201, description: 'Plan created with capacity held for next occurrence' })
  async createPlan(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CreateRecurringPlanDto,
  ) {
    return this.bookingService.createRecurringPlan(req.user.userId, dto);
  }

  @Post(':planId/skip')
  @ApiOperation({ summary: 'Skip next occurrence and advance the plan' })
  @ApiResponse({ status: 201, description: 'Occurrence skipped; capacity adjusted' })
  async skipPlan(@Param('planId') planId: string) {
    return this.bookingService.skipRecurringPlan(planId);
  }

  @Post(':planId/pause')
  @ApiOperation({ summary: 'Pause plan and restore held capacity' })
  @ApiResponse({ status: 201, description: 'Plan paused' })
  async pausePlan(@Param('planId') planId: string) {
    return this.bookingService.pauseRecurringPlan(planId);
  }

  @Post(':planId/reschedule')
  @ApiOperation({ summary: 'Reschedule next occurrence and adjust capacity' })
  @ApiResponse({ status: 201, description: 'Plan rescheduled' })
  async reschedulePlan(
    @Param('planId') planId: string,
    @Body() dto: RescheduleRecurringPlanDto,
  ) {
    return this.bookingService.rescheduleRecurringPlan(planId, dto);
  }
}
