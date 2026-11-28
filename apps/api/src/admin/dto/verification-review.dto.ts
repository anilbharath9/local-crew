import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { VerificationState } from '@localcrew/shared-types';

export class ListVerificationCasesQueryDto {
  @ApiPropertyOptional({ description: 'Filter by verification case status' })
  @IsOptional()
  @IsString()
  status?: VerificationState | string;

  @ApiPropertyOptional({ description: 'Filter by service category UUID' })
  @IsOptional()
  @IsUUID()
  category_id?: string;

  @ApiPropertyOptional({ description: 'Filter by assigned reviewer UUID' })
  @IsOptional()
  @IsUUID()
  assigned_reviewer_id?: string;
}

export class SubmitVerificationReviewDto {
  @ApiProperty({ enum: ['approve', 'reject', 'request_corrections'] })
  @IsIn(['approve', 'reject', 'request_corrections'])
  decision!: 'approve' | 'reject' | 'request_corrections';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Category checklist results' })
  @IsOptional()
  @IsObject()
  @Type(() => Object)
  checklist_results?: Record<string, unknown>;
}
