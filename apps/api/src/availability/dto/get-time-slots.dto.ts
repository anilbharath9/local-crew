import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

/**
 * Query for density-based availability slots (Task 44 / Req 11.6).
 * Supports `location` free-text plus optional lat/lng/city/pincode like search.
 */
export class GetTimeSlotsQueryDto {
  @ApiProperty({ description: 'Service category slug or UUID', example: 'electrical' })
  @IsString()
  category!: string;

  @ApiPropertyOptional({
    description: 'Free-text location (city/address); used when lat/lng not provided',
    example: 'Hyderabad',
  })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty({ description: 'Target calendar date YYYY-MM-DD', example: '2026-06-15' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @ApiPropertyOptional({ description: 'Customer latitude (WGS84)', example: 17.385 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ description: 'Customer longitude (WGS84)', example: 78.4867 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({ description: 'City name', example: 'Hyderabad' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: '6-digit postal pincode', example: '500001' })
  @IsOptional()
  @IsString()
  pincode?: string;
}
