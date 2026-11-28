import {
  Controller,
  Post,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './services/auth.service';
import { RequestOtpDto, VerifyOtpDto } from './dto/otp.dto';
import { RefreshTokenDto, RevokeSessionDto } from './dto/session.dto';
import { InitiateSnaDto, VerifySnaDto } from './dto/sna.dto';
import { VerifyMfaDto } from './dto/mfa.dto';
import { JwtAuthGuard, AuthenticatedUser } from './guards/jwt-auth.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request 6-digit OTP via SMS' })
  @ApiResponse({ status: 200, description: 'OTP sent successfully' })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (5 attempts per 10m)' })
  async requestOtp(@Body() dto: RequestOtpDto) {
    return this.authService.requestOtp(dto);
  }

  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and issue access & refresh tokens' })
  @ApiResponse({ status: 200, description: 'Verified successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or expired OTP' })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded' })
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    return this.authService.verifyOtp(dto, { ip, userAgent });
  }

  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new access + refresh token pair' })
  @ApiResponse({ status: 200, description: 'Tokens rotated successfully' })
  @ApiResponse({ status: 401, description: 'Invalid, expired, or revoked refresh token' })
  async refreshToken(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    return this.authService.refreshToken(dto, { ip, userAgent });
  }

  @Post('sessions/revoke')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current or specified session' })
  @ApiResponse({ status: 200, description: 'Session revoked successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized or session not found' })
  async revokeSession(
    @Body() dto: RevokeSessionDto,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    const targetSessionId = dto.sessionId ?? req.user.sessionId;
    return this.authService.revokeSession(req.user.userId, targetSessionId);
  }

  @Post('sna/initiate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate Silent Network Authentication (falls back to SMS OTP)' })
  @ApiResponse({ status: 200, description: 'SNA initiated or SMS OTP fallback triggered' })
  async initiateSna(@Body() dto: InitiateSnaDto) {
    return this.authService.attemptSna(dto);
  }

  @Post('sna/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify SNA token (falls back to SMS OTP on failure)' })
  @ApiResponse({ status: 200, description: 'SNA verified or SMS OTP fallback triggered' })
  async verifySna(@Body() dto: VerifySnaDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    return this.authService.verifySna(dto, { ip, userAgent });
  }

  @Post('admin/mfa/setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate TOTP secret and QR URI for Admin MFA setup' })
  @ApiResponse({ status: 200, description: 'Returns otpauth QR URI and secret' })
  @ApiResponse({ status: 403, description: 'Only admin users can configure MFA' })
  async setupAdminMfa(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.authService.setupAdminMfa(req.user.userId);
  }

  @Post('admin/mfa/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify TOTP code and mark current admin session MFA-verified' })
  @ApiResponse({ status: 200, description: 'Admin session MFA verified' })
  @ApiResponse({ status: 401, description: 'Invalid TOTP code' })
  async verifyAdminMfa(
    @Body() dto: VerifyMfaDto,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    return this.authService.verifyAdminMfa(req.user.userId, req.user.sessionId, dto.code);
  }
}
