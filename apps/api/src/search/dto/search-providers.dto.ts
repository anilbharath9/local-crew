import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import type { HospitalBranchSummary } from '../../catalog/hospital-profile';
import type { VerificationBadge } from '../verification-badges';

function toOptionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return undefined;
}

/**
 * Location input supporting GPS coordinates, city name, area, pincode, or free-text address.
 */
export interface LocationInput {
  lat?: number;
  lng?: number;
  city?: string;
  /** Neighborhood / locality (treated as address geocode hint). */
  area?: string;
  pincode?: string;
  address?: string;
}

export const PRICE_BANDS = ['budget', 'standard', 'premium'] as const;
export type PriceBand = (typeof PRICE_BANDS)[number];

export class SearchProvidersQueryDto {
  @ApiPropertyOptional({ description: 'Service category slug or UUID', example: 'electrical' })
  @IsString()
  category!: string;

  @ApiPropertyOptional({ description: 'Optional subcategory filter' })
  @IsOptional()
  @IsString()
  subcategory?: string;

  @ApiPropertyOptional({
    description: 'Requested vehicle class for car_drivers license compatibility (Req 35.5)',
    example: 'sedan',
  })
  @IsOptional()
  @IsString()
  vehicleClass?: string;

  @ApiPropertyOptional({ description: 'Customer latitude (WGS84)', example: 12.9716 })
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === null || value === '' ? undefined : Number(value),
  )
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ description: 'Customer longitude (WGS84)', example: 77.5946 })
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === null || value === '' ? undefined : Number(value),
  )
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({ description: 'City name', example: 'Bengaluru' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: 'Neighborhood / area name', example: 'Indiranagar' })
  @IsOptional()
  @IsString()
  area?: string;

  @ApiPropertyOptional({ description: '6-digit postal pincode', example: '560001' })
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional({ description: 'Free-text address (geocoding stubbed in Phase 1)' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({
    description: 'Max distance from customer coords in km (GPS/city geocode required)',
    example: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(100)
  radiusKm?: number;

  @ApiPropertyOptional({ enum: PRICE_BANDS, description: 'Price band filter' })
  @IsOptional()
  @IsIn(PRICE_BANDS)
  priceBand?: PriceBand;

  @ApiPropertyOptional({ description: 'Minimum average rating (1-5). Listings without ratings are excluded when set.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({
    description: 'When true, only partners with at least one scope-labeled verified credential',
  })
  @IsOptional()
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  verifiedOnly?: boolean;

  @ApiPropertyOptional({ description: 'Language filter (matches partner onboarding languages)', example: 'hi' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ description: 'Opaque pagination cursor' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: 'Page size (1-50)', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

/**
 * Public provider search result — strictly excludes phone_e164 and GPS coordinates.
 */
export interface ProviderSearchResult {
  listingId: string;
  partnerId: string;
  partnerDisplayName: string;
  categoryId: string;
  categorySlug: string;
  subcategory: string | null;
  title: string;
  description: string | null;
  pricingModel: string;
  pricingLabel: string | null;
  leadSlaMinutes: number | null;
  offeredContactMethods: string[];
  rankScore: number;
  isSponsored: boolean;
  /** Distance from customer location when coords resolved; never includes provider GPS. */
  distanceKm: number | null;
  /** Scope-labeled badges only — never a universal "100% safe" claim (Req 15.1). */
  verificationBadges: VerificationBadge[];
  /** Availability truth label including API-derived stale (Req 12.3, 12.4). */
  availabilityStatus: string;
  lastUpdatedAt: string | null;
  isStale: boolean;
  languages: string[];
  /** Null until reviews land; filter minRating excludes nulls when set. */
  ratingAverage: number | null;
  /** Car drivers / photographers / interior designers offer labels. */
  offerType?:
    | 'driver_only'
    | 'vehicle_included'
    | 'photographer_only'
    | 'photo_video_package'
    | 'consultation_only'
    | 'design_and_execution'
    | null;
  /** Sanitized category profile subset (never live hospital bed claims). */
  extraProfile?: Record<string, unknown> | null;
  /** Ambulance: always advertise emergency numbers in category UX (Req 36.1). */
  emergencyNumbers?: { national: string; regional: string } | null;
  /** Hospital: organization branches with static bed counts only (Req 37.4). */
  branches?: HospitalBranchSummary[] | null;
}

export interface SearchResultPage {
  results: ProviderSearchResult[];
  nextCursor: string | null;
  hasMore: boolean;
  sponsoredLabels: Record<string, boolean>;
}
