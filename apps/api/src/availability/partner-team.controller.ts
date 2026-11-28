import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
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
import {
  CreateStaffDto,
  UpdateStaffCoverageDto,
  UpdateStaffShiftsDto,
  UpdateStaffSkillsDto,
  UpdateStaffStatusDto,
} from './dto/partner-availability.dto';
import { PartnerAvailabilityService } from './partner-availability.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner')
export class PartnerTeamController {
  constructor(private readonly partnerAvailabilityService: PartnerAvailabilityService) {}

  @Get('team')
  @ApiOperation({ summary: 'List staff roster with skills, shifts, and coverage' })
  @ApiResponse({ status: 200, description: 'Team roster' })
  async listTeam(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.partnerAvailabilityService.listTeam(req.user.userId);
  }

  @Post('staff')
  @ApiOperation({ summary: 'Invite / add a staff member (organization partners)' })
  @ApiResponse({ status: 201, description: 'Staff created' })
  @ApiResponse({ status: 403, description: 'Not an organization partner' })
  async createStaff(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CreateStaffDto,
  ) {
    return this.partnerAvailabilityService.createStaff(req.user.userId, dto);
  }

  @Put('staff/:staffId/status')
  @ApiOperation({ summary: 'Update staff active/inactive/suspended status' })
  async updateStatus(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('staffId') staffId: string,
    @Body() dto: UpdateStaffStatusDto,
  ) {
    return this.partnerAvailabilityService.updateStaffStatus(
      req.user.userId,
      staffId,
      dto,
    );
  }

  @Put('staff/:staffId/skills')
  @ApiOperation({ summary: 'Set skills / vehicle permissions for a staff member' })
  async updateSkills(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('staffId') staffId: string,
    @Body() dto: UpdateStaffSkillsDto,
  ) {
    return this.partnerAvailabilityService.updateStaffSkills(
      req.user.userId,
      staffId,
      dto,
    );
  }

  @Put('staff/:staffId/shifts')
  @ApiOperation({ summary: 'Replace weekly shifts for a staff member' })
  async updateShifts(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('staffId') staffId: string,
    @Body() dto: UpdateStaffShiftsDto,
  ) {
    return this.partnerAvailabilityService.updateStaffShifts(
      req.user.userId,
      staffId,
      dto,
    );
  }

  @Put('staff/:staffId/coverage')
  @ApiOperation({ summary: 'Update coverage and assignment rules for a staff member' })
  async updateCoverage(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('staffId') staffId: string,
    @Body() dto: UpdateStaffCoverageDto,
  ) {
    return this.partnerAvailabilityService.updateStaffCoverage(
      req.user.userId,
      staffId,
      dto,
    );
  }
}
