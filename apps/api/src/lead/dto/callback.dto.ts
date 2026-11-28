import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateCallbackDto {
  @ApiProperty({ description: 'Partner UUID' })
  @IsUUID()
  partnerId!: string;

  @ApiPropertyOptional({ description: 'Published listing UUID' })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiPropertyOptional({ description: 'Optional customer note' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class PartnerCallbackActionDto {
  @ApiProperty({
    enum: ['acknowledge', 'attempt', 'reached', 'unreachable', 'close'],
  })
  @IsIn(['acknowledge', 'attempt', 'reached', 'unreachable', 'close'])
  action!: 'acknowledge' | 'attempt' | 'reached' | 'unreachable' | 'close';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ContactCaseDecisionDto {
  @ApiPropertyOptional({ description: 'Optional note' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
