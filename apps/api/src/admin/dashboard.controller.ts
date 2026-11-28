import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminMfaGuard } from '../auth/guards/admin-mfa.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdminDashboardMetrics, DashboardService } from './dashboard.service';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, AdminMfaGuard)
@Roles('admin')
@Controller('admin')
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboardService: DashboardService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get live admin command center dashboard totals' })
  @ApiResponse({
    status: 200,
    description:
      'Returns live Command Center totals, category/city funnels, platform incidents, and fetched_at',
  })
  @ApiResponse({ status: 403, description: 'Requires admin role and verified MFA' })
  async getDashboard(): Promise<AdminDashboardMetrics> {
    return this.dashboardService.getDashboardMetrics();
  }
}
