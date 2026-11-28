import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class WorkingHoursDto {
  @ApiProperty({ description: '0=Sun … 6=Sat', example: 1 })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00' })
  @Matches(/^\d{2}:\d{2}$/)
  startTime!: string;

  @ApiProperty({ example: '18:00' })
  @Matches(/^\d{2}:\d{2}$/)
  endTime!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

export class VacationWindowDto {
  @ApiProperty({ example: '2026-12-20' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  effectiveFrom!: string;

  @ApiProperty({ example: '2026-12-27' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  effectiveTo!: string;
}

export class LocalityDto {
  @ApiProperty({ enum: ['radius', 'pincode'] })
  @IsIn(['radius', 'pincode'])
  type!: 'radius' | 'pincode';

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  radiusKm?: number;

  @ApiPropertyOptional({ type: [String], example: ['500034', '500081'] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  pincodes?: string[];

  @ApiPropertyOptional({ example: { lat: 18.38, lng: 78.83 } })
  @IsOptional()
  @IsObject()
  origin?: { lat: number; lng: number };

  @ApiPropertyOptional({ example: 'Banjara Hills' })
  @IsOptional()
  @IsString()
  label?: string;
}

export class UpdatePartnerAvailabilityDto {
  @ApiPropertyOptional({ description: 'Whether the partner accepts new leads/jobs' })
  @IsOptional()
  @IsBoolean()
  acceptingNewJobs?: boolean;

  @ApiPropertyOptional({ type: [WorkingHoursDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkingHoursDto)
  workingHours?: WorkingHoursDto[];

  @ApiPropertyOptional({ type: [VacationWindowDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VacationWindowDto)
  vacations?: VacationWindowDto[];

  @ApiPropertyOptional({ type: LocalityDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalityDto)
  locality?: LocalityDto;
}

export class CreateStaffDto {
  @ApiProperty({ example: 'Ravi Kumar' })
  @IsString()
  fullName!: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @IsString()
  phoneE164?: string;
}

export class UpdateStaffSkillsDto {
  @ApiProperty({ description: 'Service category UUID' })
  @IsString()
  categoryId!: string;

  @ApiPropertyOptional({ type: [String], example: ['wiring', 'panel'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skillTags?: string[];

  @ApiPropertyOptional({ type: [String], example: ['sedan', 'suv'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permittedVehicleTypes?: string[];
}

export class UpdateStaffShiftsDto {
  @ApiProperty({ type: [WorkingHoursDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkingHoursDto)
  shifts!: WorkingHoursDto[];
}

export class UpdateStaffCoverageDto {
  @ApiPropertyOptional({ description: 'Preferred coverage locality label' })
  @IsOptional()
  @IsString()
  coverageLabel?: string;

  @ApiPropertyOptional({ description: 'Max concurrent jobs this staff can cover' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxConcurrentJobs?: number;

  @ApiPropertyOptional({
    description: 'Assignment rule notes (e.g. prefer mornings, no night shifts)',
  })
  @IsOptional()
  @IsString()
  assignmentRules?: string;

  @ApiPropertyOptional({ description: 'Approve replacement workers for this staff seat' })
  @IsOptional()
  @IsBoolean()
  allowReplacements?: boolean;
}

export class UpdateStaffStatusDto {
  @ApiProperty({ enum: ['active', 'inactive', 'suspended'] })
  @IsIn(['active', 'inactive', 'suspended'])
  status!: 'active' | 'inactive' | 'suspended';
}
