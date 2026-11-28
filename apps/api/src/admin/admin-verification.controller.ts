import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminMfaGuard } from '../auth/guards/admin-mfa.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdminVerificationService } from './admin-verification.service';
import {
  ListVerificationCasesQueryDto,
  SubmitVerificationReviewDto,
} from './dto/verification-review.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, AdminMfaGuard)
@Roles('admin')
@Controller('admin')
export class AdminVerificationController {
  constructor(private readonly adminVerificationService: AdminVerificationService) {}

  @Get('verification-cases')
  @ApiOperation({ summary: 'List verification cases with optional filters' })
  @ApiResponse({ status: 200, description: 'Filtered verification cases' })
  @ApiResponse({ status: 403, description: 'Requires admin role and verified MFA' })
  async listCases(@Query() query: ListVerificationCasesQueryDto) {
    return this.adminVerificationService.listCases(query);
  }

  @Post('verification-cases/:id/review')
  @ApiOperation({
    summary: 'Submit a verification review decision (secondary approval for high-risk)',
  })
  @ApiResponse({ status: 201, description: 'Review recorded and case transitioned when eligible' })
  @ApiResponse({ status: 403, description: 'Requires admin role and verified MFA' })
  @ApiResponse({ status: 404, description: 'Verification case not found' })
  @ApiResponse({ status: 409, description: 'Invalid state or secondary approver required' })
  async submitReview(
    @Param('id') id: string,
    @Body() dto: SubmitVerificationReviewDto,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    return this.adminVerificationService.submitReview(id, dto, {
      adminId: req.user.userId,
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
  }
}
