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
import { VerifyBankAccountDto } from './dto/verify-bank-account.dto';
import { FinanceService } from './finance.service';

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner')
export class BankAccountController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('earnings')
  @ApiOperation({
    summary:
      'Partner earnings dashboard totals from ledger_entries (Req 20.1, 20.2)',
  })
  @ApiResponse({ status: 200, description: 'Earnings summary derived from ledger' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 404, description: 'Partner not found' })
  async getEarnings(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.financeService.getPartnerEarnings(req.user.userId);
  }

  @Post('bank-account/verify')
  @ApiOperation({
    summary: 'Verify partner bank account via penny-drop (Phase 1 stub)',
  })
  @ApiResponse({ status: 201, description: 'Bank account verified' })
  @ApiResponse({ status: 403, description: 'Requires partner role' })
  @ApiResponse({ status: 404, description: 'Partner not found' })
  @ApiResponse({ status: 409, description: 'Name mismatch or verification failed' })
  async verifyBankAccount(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: VerifyBankAccountDto,
  ) {
    return this.financeService.verifyBankAccount(req.user.userId, dto);
  }
}
