import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const DECLARED_PAYMENT_METHODS = [
  'cash',
  'upi_offline',
  'card_offline',
] as const;

export type DeclaredPaymentMethod = (typeof DECLARED_PAYMENT_METHODS)[number];

export class DeclarePaymentDto {
  @ApiProperty({
    enum: DECLARED_PAYMENT_METHODS,
    description:
      'Offline collection method. Self-reported only — never gateway-confirmed (Req 40.5).',
    example: 'cash',
  })
  @IsIn(DECLARED_PAYMENT_METHODS)
  paymentMethod!: DeclaredPaymentMethod;

  @ApiPropertyOptional({
    description:
      'Amount in paise. Defaults to booking.agreed_rate_paise when omitted.',
    example: 149900,
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  @Min(1)
  amountPaise?: number;

  @ApiPropertyOptional({
    description: 'Optional partner note (stored on payment intent description path)',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
