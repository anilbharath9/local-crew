import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateLeadDto {
  @ApiProperty({ description: 'Category UUID or slug', example: 'electrical' })
  @IsString()
  categoryId!: string;

  @ApiPropertyOptional({ description: 'Optional target ServiceListing UUID' })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiProperty({
    description: 'Schema-driven questionnaire answers',
    example: { issue_type: 'repair', notes: 'MCB trips frequently' },
  })
  @IsObject()
  answers!: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Optional attachment references', default: [] })
  @IsOptional()
  @IsArray()
  attachments?: unknown[];

  @ApiPropertyOptional({
    description:
      'Required true when category before/after media is attached (cleaning Req 34.7)',
  })
  @IsOptional()
  @IsBoolean()
  beforeAfterMediaPermission?: boolean;

  @ApiPropertyOptional({
    description: 'If true, immediately transition from DRAFT to SUBMITTED',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}
