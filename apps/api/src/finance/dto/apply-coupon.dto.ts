import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class ApplyCouponDto {
  @ApiPropertyOptional({
    description: 'Coupon code to redeem, or BEST / omit with suggestBest for suggestion',
    example: 'SAVE10',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @ApiProperty({
    description: 'Checkout amount in paise before discount',
    example: 149900,
  })
  @IsInt()
  @IsPositive()
  @Min(1)
  checkoutAmountPaise!: number;

  @ApiPropertyOptional({ description: 'Optional booking / checkout id for redemption record' })
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @ApiPropertyOptional({
    description:
      'When true (or when couponCode is empty/"BEST"), return the best applicable coupon suggestion',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  suggestBest?: boolean;
}
