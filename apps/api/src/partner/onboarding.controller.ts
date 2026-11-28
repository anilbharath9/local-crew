import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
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
import { UpsertOnboardingDto } from './dto/onboarding.dto';
import { OnboardingService } from './onboarding.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post('onboarding')
  @ApiOperation({ summary: 'Upsert the authenticated partner onboarding step' })
  @ApiResponse({ status: 201, description: 'Onboarding step upserted' })
  @ApiResponse({ status: 400, description: 'Missing required fields for the step' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 409, description: 'Illegal onboarding step progression' })
  async upsertOnboarding(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: UpsertOnboardingDto,
  ) {
    return this.onboardingService.upsertOnboarding(req.user.userId, dto);
  }

  @Get('onboarding')
  @ApiOperation({ summary: 'Get the authenticated partner onboarding state' })
  @ApiResponse({ status: 200, description: 'Current onboarding state and enrollments' })
  @ApiResponse({ status: 404, description: 'Partner onboarding has not started' })
  async getOnboarding(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.onboardingService.getOnboarding(req.user.userId);
  }
}
