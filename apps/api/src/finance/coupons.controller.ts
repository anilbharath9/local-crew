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
import { ApplyCouponDto } from './dto/apply-coupon.dto';
import { FinanceService } from './finance.service';

@ApiTags('Coupons')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('customer')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly financeService: FinanceService) {}

  @Post('apply')
  @ApiOperation({
    summary:
      'Apply a coupon or request best-coupon suggestion at checkout (Req 41.3)',
  })
  @ApiResponse({ status: 201, description: 'Coupon applied or suggestion returned' })
  @ApiResponse({ status: 404, description: 'Coupon not found' })
  @ApiResponse({ status: 409, description: 'Expired or usage limit reached' })
  async apply(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: ApplyCouponDto,
  ) {
    return this.financeService.applyCoupon(req.user.userId, dto);
  }
}
