import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class WalletTransactionDto {
  @ApiProperty({ enum: ['credit', 'debit'], example: 'credit' })
  @IsIn(['credit', 'debit'])
  type!: 'credit' | 'debit';

  @ApiProperty({ description: 'Amount in paise (positive integer)', example: 10000 })
  @IsInt()
  @IsPositive()
  @Min(1)
  amountPaise!: number;

  @ApiProperty({
    enum: ['platform_credit', 'cashback', 'referral_bonus', 'coupon_credit', 'spend', 'external_withdraw'],
    description: 'Wallet transaction category (Req 41.1)',
  })
  @IsIn([
    'platform_credit',
    'cashback',
    'referral_bonus',
    'coupon_credit',
    'spend',
    'external_withdraw',
  ])
  category!:
    | 'platform_credit'
    | 'cashback'
    | 'referral_bonus'
    | 'coupon_credit'
    | 'spend'
    | 'external_withdraw';

  @ApiPropertyOptional({ description: 'Optional booking linkage' })
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
