import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Length,
} from 'class-validator';

export type PartnerLeadResponseAction =
  | 'accept'
  | 'decline'
  | 'quote'
  | 'alternate_slot';

export class RespondToLeadDto {
  @ApiProperty({
    enum: ['accept', 'decline', 'quote', 'alternate_slot'],
    description: 'Partner action on the routed lead',
  })
  @IsIn(['accept', 'decline', 'quote', 'alternate_slot'])
  responseType!: PartnerLeadResponseAction;

  @ApiPropertyOptional({ description: 'Optional reason or note (required for decline)' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    description: 'Quote amount in paise (required when responseType is quote)',
    example: 149900,
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  amountPaise?: number;

  @ApiPropertyOptional({ description: '3-letter currency code', default: 'INR' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional({ description: 'Optional line-item breakdown' })
  @IsOptional()
  @IsObject()
  breakdown?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Basis/scope of the quote' })
  @IsOptional()
  @IsString()
  quoteBasis?: string;

  @ApiPropertyOptional({ description: 'ISO-8601 quote expiration timestamp' })
  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  @ApiPropertyOptional({
    description: 'Suggested alternate slot start (ISO-8601) when responseType is alternate_slot',
  })
  @IsOptional()
  @IsISO8601()
  suggestedSlotStart?: string;

  @ApiPropertyOptional({
    description: 'Suggested alternate slot end (ISO-8601) when responseType is alternate_slot',
  })
  @IsOptional()
  @IsISO8601()
  suggestedSlotEnd?: string;
}
