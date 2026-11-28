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
import { VerifyFaceLivenessDto } from './dto/verify-face-liveness.dto';
import { VerificationService } from './verification.service';

@ApiTags('Verification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('verification')
export class FaceLivenessController {
  constructor(private readonly verificationService: VerificationService) {}

  @Post('face/liveness')
  @ApiOperation({
    summary:
      'Submit on-device liveness selfie for server-side template matching (Phase 1 stub)',
  })
  @ApiResponse({ status: 201, description: 'Face liveness verified and stored' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 404, description: 'Partner, case, or reference document not found' })
  @ApiResponse({ status: 409, description: 'Liveness not confirmed or face match failed' })
  async verifyFaceLiveness(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: VerifyFaceLivenessDto,
  ) {
    return this.verificationService.verifyFaceLiveness(req.user.userId, dto);
  }
}
