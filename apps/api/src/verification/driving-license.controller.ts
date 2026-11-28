import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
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
import { VerifyDrivingLicenseDto } from './dto/verify-driving-license.dto';
import { VerificationService } from './verification.service';

@ApiTags('Verification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('verification')
export class DrivingLicenseController {
  constructor(private readonly verificationService: VerificationService) {}

  @Post('driving-license/verify')
  @ApiOperation({
    summary: 'Verify driving license via dedicated DL API (Phase 1 stub)',
  })
  @ApiResponse({ status: 201, description: 'Driving license verified and stored' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 404, description: 'Partner or verification case not found' })
  @ApiResponse({ status: 409, description: 'Name mismatch or verification failed' })
  async verifyDrivingLicense(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: VerifyDrivingLicenseDto,
  ) {
    return this.verificationService.verifyDrivingLicense(req.user.userId, dto);
  }
}
