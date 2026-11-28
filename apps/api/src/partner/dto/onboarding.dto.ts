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
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export const ONBOARDING_STEPS = [
  'phone_verification',
  'individual_or_org',
  'category_selection',
  'address_and_coverage',
  'evidence_upload',
  'consent',
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export class OrganizationOnboardingDto {
  @ApiProperty({ example: '[DEMO] — NOT REAL Flow Plumbing LLP' })
  @IsString()
  @MaxLength(255)
  legalName!: string;

  @ApiProperty({ enum: ['team', 'hospital', 'fleet_operator', 'agency'] })
  @IsIn(['team', 'hospital', 'fleet_operator', 'agency'])
  orgType!: 'team' | 'hospital' | 'fleet_operator' | 'agency';

  @ApiPropertyOptional({
    description: 'Optional placeholder only — never seed real GSTINs (Req 63.6)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  gstin?: string;

  @ApiPropertyOptional({
    description: 'Optional placeholder only — never seed real PANs (Req 63.6)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationNumber?: string;
}

export class AddressDto {
  @ApiProperty({ example: 'Road No. 12, Banjara Hills' })
  @IsString()
  @MaxLength(255)
  line1!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  line2?: string;

  @ApiProperty({ example: 'Sircilla' })
  @IsString()
  @MaxLength(100)
  city!: string;

  @ApiProperty({ example: 'Telangana' })
  @IsString()
  @MaxLength(100)
  state!: string;

  @ApiProperty({ example: '500034' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'pincode must be a 6-digit Indian PIN' })
  pincode!: string;
}

export class CoverageDto {
  @ApiProperty({ enum: ['radius', 'pincode'] })
  @IsIn(['radius', 'pincode'])
  type!: 'radius' | 'pincode';

  @ApiPropertyOptional({ description: 'Required when type is radius' })
  @IsOptional()
  @IsInt()
  @IsPositive()
  radiusKm?: number;

  @ApiPropertyOptional({ description: 'Required when type is pincode' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  pincodes?: string[];

  @ApiPropertyOptional({
    description: 'Optional origin for radius coverage',
    example: { lat: 18.38, lng: 78.83 },
  })
  @IsOptional()
  @IsObject()
  origin?: { lat: number; lng: number };
}

export class EvidenceItemDto {
  @ApiProperty({ example: 'aadhaar_digilocker_stub' })
  @IsString()
  @MaxLength(100)
  type!: string;

  @ApiProperty({
    example: 'private/aadhaar/<userId>/<uuid>.jpg',
    description:
      'Storage key from POST /v1/uploads/presign (UploadModule); clients PUT the file to the returned uploadUrl first',
  })
  @IsString()
  @MaxLength(500)
  uploadRef!: string;
}

export class UpsertOnboardingDto {
  @ApiProperty({
    enum: ONBOARDING_STEPS,
    description: 'Onboarding step to upsert / advance to',
  })
  @IsIn(ONBOARDING_STEPS)
  step!: OnboardingStep;

  @ApiPropertyOptional({ example: '[DEMO] — NOT REAL Spark Electricals' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  displayName?: string;

  @ApiPropertyOptional({ enum: ['individual', 'organization'] })
  @IsOptional()
  @IsIn(['individual', 'organization'])
  partnerType?: 'individual' | 'organization';

  @ApiPropertyOptional({ type: OrganizationOnboardingDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OrganizationOnboardingDto)
  organization?: OrganizationOnboardingDto;

  @ApiPropertyOptional({
    description: 'Service category UUIDs or slugs to enroll (pending until verified)',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({ type: AddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressDto)
  address?: AddressDto;

  @ApiPropertyOptional({ type: CoverageDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CoverageDto)
  coverage?: CoverageDto;

  @ApiPropertyOptional({ type: [EvidenceItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => EvidenceItemDto)
  evidence?: EvidenceItemDto[];

  @ApiPropertyOptional({ description: 'Required true when advancing to consent' })
  @IsOptional()
  @IsBoolean()
  consentAccepted?: boolean;
}
