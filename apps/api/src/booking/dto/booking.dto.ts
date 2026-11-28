import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { BookingState } from '@localcrew/shared-types';

const BOOKING_STATES: BookingState[] = [
  'REQUESTED',
  'AWAITING_PARTNER',
  'PARTNER_ACCEPTED',
  'CONFIRMED',
  'ASSIGNED',
  'EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
  'SERVICE_MARKED_COMPLETE',
  'CUSTOMER_CONFIRMED',
  'DISPUTED',
  'REFUND_PENDING',
  'CLOSED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_PARTNER',
  'NO_SHOW',
  'REFUNDED',
  'ADMIN_CLOSED',
];

export class CreateBookingDto {
  @ApiProperty({ description: 'Partner UUID' })
  @IsUUID()
  partnerId!: string;

  @ApiProperty({ description: 'Category UUID or slug', example: 'electrical' })
  @IsString()
  categoryId!: string;

  @ApiPropertyOptional({ description: 'Optional originating Lead UUID' })
  @IsOptional()
  @IsUUID()
  leadId?: string;

  @ApiProperty({ description: 'Agreed rate in paise', example: 149900 })
  @IsInt()
  @IsPositive()
  agreedRatePaise!: number;

  @ApiProperty({ description: 'Frozen agreed terms snapshot' })
  @IsObject()
  agreedTerms!: Record<string, unknown>;

  @ApiProperty({ description: 'Frozen customer snapshot (name, masked phone, address)' })
  @IsObject()
  customerSnapshot!: Record<string, unknown>;

  @ApiProperty({ description: 'Frozen partner snapshot (name, contact, listing)' })
  @IsObject()
  partnerSnapshot!: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Scheduled start timestamp (ISO-8601)' })
  @IsOptional()
  @IsISO8601()
  scheduledStart?: string;

  @ApiPropertyOptional({ description: 'Scheduled end timestamp (ISO-8601)' })
  @IsOptional()
  @IsISO8601()
  scheduledEnd?: string;

  @ApiPropertyOptional({
    description:
      'Artist/event equipment resource UUIDs to reserve atomically with the booking (Req 38.3). Stored on agreedTerms.',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  equipmentIds?: string[];

  @ApiPropertyOptional({ description: 'Surge multiplier', default: 1.0 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  surgeMultiplier?: number;
}

export class TransitionBookingDto {
  @ApiProperty({ enum: BOOKING_STATES, description: 'Target booking state' })
  @IsIn(BOOKING_STATES)
  toState!: BookingState;

  @ApiPropertyOptional({ description: 'Optional reason for the transition' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    description: 'Completion proof URLs (required for SERVICE_MARKED_COMPLETE)',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  completionProofUrls?: string[];
}

export class AssignStaffDto {
  @ApiPropertyOptional({
    description:
      'Preferred worker IDs. If a preferred worker is already reserved, another active worker under the same partner is assigned.',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  staffIds?: string[];

  @ApiPropertyOptional({
    description:
      'Equipment resource UUIDs reserved atomically with staff (artists/troupe). Overlap → 409 RESERVATION_CONFLICT (Req 38.3).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  equipmentIds?: string[];

  @ApiPropertyOptional({
    description: 'Number of workers to assign. Defaults to preferred list length or 1.',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

export class StartWorkSessionDto {
  @ApiProperty({
    enum: ['manual', 'auto_consent'],
    description: 'manual start, or auto_consent when partner previously granted consent',
  })
  @IsIn(['manual', 'auto_consent'])
  trigger!: 'manual' | 'auto_consent';
}

export class StopWorkSessionDto {
  @ApiPropertyOptional({ description: 'Optional note when stopping the session' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class AdjustWorkSessionDto {
  @ApiProperty({ description: 'Corrected duration in seconds', example: 3600 })
  @IsInt()
  @Min(0)
  newDurationSeconds!: number;

  @ApiProperty({ description: 'Mandatory supervisor reason for the correction' })
  @IsString()
  reason!: string;
}

export type ArrivalVerifyMethod = 'qr' | 'code' | 'manual_override';

export class VerifyArrivalDto {
  @ApiPropertyOptional({
    enum: ['qr', 'code', 'manual_override'],
    description:
      'Verification method. Defaults to qr when qrToken is supplied (backward compatible).',
  })
  @IsOptional()
  @IsIn(['qr', 'code', 'manual_override'])
  method?: ArrivalVerifyMethod;

  @ApiPropertyOptional({
    description: 'Raw one-time QR token scanned from the customer app (method=qr)',
  })
  @ValidateIf((o: VerifyArrivalDto) => (o.method ?? (o.qrToken ? 'qr' : undefined)) === 'qr')
  @IsString()
  qrToken?: string;

  @ApiPropertyOptional({
    description: 'Shareable 3-digit arrival code from the customer (method=code)',
    example: '482',
  })
  @ValidateIf((o: VerifyArrivalDto) => o.method === 'code')
  @Matches(/^\d{3}$/, { message: 'arrivalCode must be exactly 3 digits' })
  arrivalCode?: string;

  @ApiPropertyOptional({
    description: 'Audit reason when partner manually confirms identity (method=manual_override)',
  })
  @ValidateIf((o: VerifyArrivalDto) => o.method === 'manual_override')
  @IsString()
  @MinLength(3)
  overrideReason?: string;

  @ApiPropertyOptional({
    description: 'Explicit identity confirmation flag required for manual_override',
  })
  @ValidateIf((o: VerifyArrivalDto) => o.method === 'manual_override')
  @IsBoolean()
  confirmedIdentity?: boolean;
}

export class UploadCompletionProofDto {
  @ApiProperty({
    description: 'Signed/CDN image URL (upload handled by UploadModule in Phase 5)',
    example: 'https://cdn.example.com/proofs/job-1.jpg',
  })
  @IsString()
  imageUrl!: string;

  @ApiProperty({
    description: 'Private object storage key for the proof image',
    example: 'private/completion-proofs/booking-1/proof-1.jpg',
  })
  @IsString()
  storageKey!: string;
}

export class CreateRecurringPlanDto {
  @ApiProperty({ description: 'Partner UUID' })
  @IsUUID()
  partnerId!: string;

  @ApiProperty({ description: 'Category UUID or slug', example: 'cleaning' })
  @IsString()
  categoryId!: string;

  @ApiProperty({ enum: ['hourly', 'weekly', 'monthly'] })
  @IsIn(['hourly', 'weekly', 'monthly'])
  cadence!: 'hourly' | 'weekly' | 'monthly';

  @ApiProperty({
    description: 'Schedule payload including startAt, duration, snapshots, optional staffIds',
  })
  @IsObject()
  schedule!: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Require same crew across occurrences (Req 59.2)' })
  @IsOptional()
  crewContinuityRequired?: boolean;
}

export class RescheduleRecurringPlanDto {
  @ApiProperty({ description: 'New next occurrence (ISO-8601)' })
  @IsISO8601()
  nextOccurrence!: string;
}
