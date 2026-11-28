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
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { VerificationService } from './verification.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Post('verification')
  @ApiOperation({
    summary: 'Submit verification documents (Aadhaar via DigiLocker stub or OCR fallback)',
  })
  @ApiResponse({ status: 201, description: 'Document attached to verification case' })
  @ApiResponse({ status: 400, description: 'Missing documentUrl for OCR submission' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 404, description: 'Partner or verification case not found' })
  async submitVerification(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: SubmitVerificationDto,
  ) {
    return this.verificationService.submitPartnerVerification(req.user.userId, dto);
  }
}
