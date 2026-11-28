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
import { WalletTransactionDto } from './dto/wallet-transaction.dto';
import { ClaimReferralDto } from './dto/claim-referral.dto';
import { FinanceService } from './finance.service';

@ApiTags('Wallet')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('customer')
@Controller()
export class WalletController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('wallet/balance')
  @ApiOperation({ summary: 'Customer wallet balance + recent transactions (Req 41.1)' })
  @ApiResponse({ status: 200, description: 'Wallet balance in paise with history' })
  async getBalance(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.financeService.getWalletBalance(req.user.userId);
  }

  @Post('wallet/transactions')
  @ApiOperation({
    summary:
      'Credit or debit customer wallet via immutable ledger entries (Req 41.4); rejects negative balance',
  })
  @ApiResponse({ status: 201, description: 'Wallet transaction recorded' })
  @ApiResponse({ status: 403, description: 'External withdraw disabled' })
  @ApiResponse({ status: 409, description: 'Insufficient wallet balance' })
  async postTransaction(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: WalletTransactionDto,
  ) {
    return this.financeService.processWalletTransaction(req.user.userId, dto);
  }

  @Post('referrals/claim')
  @ApiOperation({ summary: 'Claim a referrer code once (Req 41.2)' })
  @ApiResponse({ status: 201, description: 'Referral attribution saved' })
  @ApiResponse({ status: 409, description: 'Already claimed' })
  async claimReferral(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: ClaimReferralDto,
  ) {
    return this.financeService.claimReferralCode(req.user.userId, dto);
  }
}
