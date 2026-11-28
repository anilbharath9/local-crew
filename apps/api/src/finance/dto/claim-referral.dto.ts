import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ClaimReferralDto {
  @ApiProperty({ description: 'Referrer\'s unique referral code', example: 'SNX11111111' })
  @IsString()
  @MinLength(4)
  @MaxLength(20)
  referralCode!: string;
}