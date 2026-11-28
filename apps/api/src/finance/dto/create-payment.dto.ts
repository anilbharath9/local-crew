import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsPositive, IsString, IsUUID, Min } from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({ description: 'Booking UUID to charge' })
  @IsUUID()
  bookingId!: string;

  @ApiProperty({
    description: 'Amount in paise (integer). Defaults to booking.agreed_rate_paise when omitted.',
    example: 149900,
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  @Min(1)
  amountPaise?: number;

  @ApiPropertyOptional({ description: 'Idempotency key for create', example: 'pay-idem-1' })
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
