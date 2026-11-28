import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';

/**
 * Cancel a UPI e-Mandate at any time (Req 40.6).
 * Prefer `mandateId`; `planId` may be used when the customer knows the plan but not the token.
 */
export class CancelMandateDto {
  @ApiPropertyOptional({
    description: 'UPI e-Mandate id stored on the recurring plan',
    example: 'stub_mandate_fixture_001',
  })
  @IsOptional()
  @IsString()
  mandateId?: string;

  @ApiPropertyOptional({
    description: 'Recurring booking plan UUID that owns the mandate',
  })
  @IsOptional()
  @IsUUID()
  planId?: string;
}
