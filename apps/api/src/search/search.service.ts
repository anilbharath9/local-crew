import {
  BadRequestException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { resolveAvailabilityTruthLabel } from '../availability/availability-truth';
import type {
  AvailabilitySource,
  AvailabilityStatus,
} from '../availability/entities/availability-snapshot.entity';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import {
  LocationInput,
  PriceBand,
  ProviderSearchResult,
  SearchResultPage,
} from './dto/search-providers.dto';
import {
  GEOCODING_PROVIDER,
  GeocodedPoint,
  GeocodingProvider,
} from './geocoding.provider';
import {
  RankableCandidate,
  decodeSearchCursor,
  encodeSearchCursor,
  rankProviders,
} from './ranking';
import { AMBULANCE_EMERGENCY_NUMBERS } from '../catalog/ambulance-profile';
import { driverMatchesRequestedVehicleClass } from '../catalog/car-driver-profile';
import {
  type HospitalBranchSummary,
  toHospitalSearchExtraProfile,
} from '../catalog/hospital-profile';
import { buildVerificationBadges, type VerificationBadge } from './verification-badges';

function parseExtraProfile(
  raw: Record<string, unknown> | string | null | undefined,
): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return raw;
}

function sanitizeExtraProfileForSearch(
  categorySlug: string,
  profile: Record<string, unknown>,
): Record<string, unknown> | null {
  if (!profile || Object.keys(profile).length === 0) return null;
  if (categorySlug === 'hospital') {
    return toHospitalSearchExtraProfile(profile);
  }
  if (categorySlug === 'ambulance') {
    return {
      serviceTypes: profile.serviceTypes ?? [],
      equipmentCapabilities: profile.equipmentCapabilities ?? [],
      staffedConfiguration: profile.staffedConfiguration ?? null,
      serviceRadiusKm: profile.serviceRadiusKm ?? null,
      operatingHours: profile.operatingHours ?? null,
      cityOrRegion: profile.cityOrRegion ?? null,
      availableNowClaims: null,
      icuCapabilityClaims: null,
      doctorOnboardClaims: null,
    };
  }
  if (categorySlug === 'car_drivers') {
    return {
      offerType: profile.offerType ?? null,
      permittedVehicleTypes: profile.permittedVehicleTypes ?? [],
      languages: profile.languages ?? [],
      experienceYears: profile.experienceYears ?? null,
      licenseLastDigits: profile.licenseLastDigits ?? null,
      transmissionProficiency: profile.transmissionProficiency ?? [],
    };
  }
  if (categorySlug === 'photographers') {
    return {
      offerType: profile.offerType ?? null,
      specialties: profile.specialties ?? [],
      portfolioSummary: profile.portfolioSummary ?? null,
      crewCount: profile.crewCount ?? null,
      startingPackageInr: profile.startingPackageInr ?? null,
      deliveryTurnaroundDays: profile.deliveryTurnaroundDays ?? null,
      serviceArea: profile.serviceArea ?? null,
      languages: profile.languages ?? [],
    };
  }
  if (categorySlug === 'paint_artists') {
    return {
      paintSpecialties: profile.paintSpecialties ?? [],
      portfolioSummary: profile.portfolioSummary ?? null,
      crewRosterSize: profile.crewRosterSize ?? null,
      packageInclusions: profile.packageInclusions ?? [],
      instrumentsOrEquipment: profile.instrumentsOrEquipment ?? [],
    };
  }
  if (categorySlug === 'interior_designers') {
    return {
      offerType: profile.offerType ?? null,
      specialties: profile.specialties ?? [],
      portfolioSummary: profile.portfolioSummary ?? null,
      styleTags: profile.styleTags ?? [],
      crewCount: profile.crewCount ?? null,
      startingConsultationInr: profile.startingConsultationInr ?? null,
      typicalProjectWeeks: profile.typicalProjectWeeks ?? null,
      serviceArea: profile.serviceArea ?? null,
      languages: profile.languages ?? [],
    };
  }
  return profile;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SearchQuery {
  category: string;
  subcategory?: string;
  /** Car drivers: filter by permitted vehicle types (Req 35.5). */
  vehicleClass?: string;
  location: LocationInput;
  radiusKm?: number;
  priceBand?: PriceBand;
  minRating?: number;
  verifiedOnly?: boolean;
  language?: string;
  cursor?: string;
  limit?: number;
}

interface RawSearchRow {
  listing_id: string;
  partner_id: string;
  partner_display_name: string;
  partner_status: string;
  partner_organization_id: string | null;
  partner_onboarding_data: Record<string, unknown> | string | null;
  category_id: string;
  category_slug: string;
  subcategory: string | null;
  title: string;
  description: string | null;
  pricing_model: string;
  pricing_label: string | null;
  lead_sla_minutes: number | null;
  offered_contact_methods: string[] | null;
  extra_profile: Record<string, unknown> | string | null;
  updated_at: Date | string;
  coverage_type: string;
  distance_km: number | string | null;
}

type PartnerEnrichment = {
  badges: VerificationBadge[];
  availabilityStatus: string;
  lastUpdatedAt: string | null;
  isStale: boolean;
  languages: string[];
  ratingAverage: number | null;
};

interface CandidateRecord extends RankableCandidate {
  result: Omit<ProviderSearchResult, 'rankScore'>;
  /** Partner organization for hospital branch lookup (Req 37.4). */
  organizationId: string | null;
}

const PRICE_BAND_MODELS: Record<PriceBand, string[]> = {
  budget: ['inspection', 'hourly'],
  standard: ['fixed_quote', 'visit'],
  premium: ['quote', 'package', 'retainer'],
};

@Injectable()
export class SearchService {
  constructor(
    @InjectRepository(ServiceListing)
    private readonly listingRepository: Repository<ServiceListing>,
    @Inject(GEOCODING_PROVIDER)
    private readonly geocodingProvider: GeocodingProvider,
  ) {}

  /**
   * Search published service listings matching category and customer location (Req 4.1–4.3, 5.1, 12.3, 15.1).
   * Never returns unpublished listings, phone_e164, or GPS coordinates.
   */
  async searchProviders(
    query: SearchQuery,
    referenceNowMs: number = Date.now(),
  ): Promise<SearchResultPage> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);

    const decodedCursor = query.cursor ? decodeSearchCursor(query.cursor) : null;
    if (query.cursor && !decodedCursor) {
      throw new BadRequestException({
        code: 'INVALID_CURSOR',
        message: 'Invalid pagination cursor',
        correlationId: crypto.randomUUID(),
      });
    }

    const { coords, pincode } = await this.resolveLocation(query.location);
    if (!coords && !pincode) {
      return {
        results: [],
        nextCursor: null,
        hasMore: false,
        sponsoredLabels: {},
      };
    }

    const qb = this.listingRepository
      .createQueryBuilder('listing')
      .innerJoin('listing.category', 'category')
      .innerJoin('listing.partner', 'partner')
      .innerJoin('listing.serviceAreas', 'area')
      .select([
        'listing.id AS listing_id',
        'listing.partner_id AS partner_id',
        'partner.display_name AS partner_display_name',
        'partner.status AS partner_status',
        'partner.organization_id AS partner_organization_id',
        'partner.onboarding_data AS partner_onboarding_data',
        'listing.category_id AS category_id',
        'category.slug AS category_slug',
        'listing.subcategory AS subcategory',
        'listing.title AS title',
        'listing.description AS description',
        'listing.pricing_model AS pricing_model',
        'listing.pricing_label AS pricing_label',
        'listing.lead_sla_minutes AS lead_sla_minutes',
        'listing.offered_contact_methods AS offered_contact_methods',
        'listing.extra_profile AS extra_profile',
        'listing.updated_at AS updated_at',
        'area.coverage_type AS coverage_type',
      ])
      .where('listing.is_published = :isPublished', { isPublished: true })
      .andWhere('category.is_hidden = :isHidden', { isHidden: false });

    if (UUID_REGEX.test(query.category)) {
      qb.andWhere('category.id = :categoryId', { categoryId: query.category });
    } else {
      qb.andWhere('category.slug = :categorySlug', { categorySlug: query.category });
    }

    if (query.subcategory) {
      qb.andWhere('listing.subcategory = :subcategory', {
        subcategory: query.subcategory,
      });
    }

    if (coords) {
      qb.addSelect(
        'CASE WHEN area.origin_point IS NOT NULL THEN ST_Distance(area.origin_point, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0 ELSE NULL END',
        'distance_km',
      );
      qb.setParameters({ lat: coords.lat, lng: coords.lng });
    } else {
      qb.addSelect('NULL', 'distance_km');
    }

    const spatialClauses: string[] = [];
    if (coords) {
      spatialClauses.push(
        "(area.coverage_type = 'polygon' AND ST_Intersects(area.geom, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography))",
        "(area.coverage_type = 'radius' AND ST_DWithin(area.origin_point, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, COALESCE(area.radius_km, 0) * 1000))",
      );
    }
    if (pincode) {
      spatialClauses.push("(area.coverage_type = 'pincode' AND :pincode = ANY(area.pincodes))");
      qb.setParameter('pincode', pincode);
    }

    qb.andWhere(`(${spatialClauses.join(' OR ')})`);

    const rawRows = await qb.getRawMany<RawSearchRow>();
    const enrichments = await this.loadPartnerEnrichments(
      [...new Set(rawRows.map((r) => r.partner_id))],
      new Date(referenceNowMs),
    );

    let candidates = this.deduplicateCandidates(rawRows, enrichments);
    candidates = this.applyDiscoveryFilters(candidates, query);

    const ranked = rankProviders(candidates, referenceNowMs);

    const filtered = decodedCursor
      ? ranked.filter(
          (item) =>
            item.rankScore < decodedCursor.rankScore ||
            (item.rankScore === decodedCursor.rankScore &&
              item.candidate.listingId > decodedCursor.listingId),
        )
      : ranked;

    const hasMore = filtered.length > limit;
    const pageItems = filtered.slice(0, limit);

    const results: ProviderSearchResult[] = pageItems.map((item) => ({
      ...item.candidate.result,
      rankScore: item.rankScore,
      branches: item.candidate.result.categorySlug === 'hospital' ? [] : null,
    }));

    await this.attachHospitalBranches(
      results,
      pageItems.map((item) => ({
        listingId: item.candidate.listingId,
        organizationId: item.candidate.organizationId,
        categorySlug: item.candidate.result.categorySlug,
      })),
    );

    const lastItem = pageItems[pageItems.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? encodeSearchCursor({
            rankScore: lastItem.rankScore,
            listingId: lastItem.candidate.listingId,
          })
        : null;

    const sponsoredLabels: Record<string, boolean> = {};
    for (const r of results) {
      sponsoredLabels[r.listingId] = r.isSponsored;
    }

    return {
      results,
      nextCursor,
      hasMore,
      sponsoredLabels,
    };
  }

  private applyDiscoveryFilters(
    candidates: CandidateRecord[],
    query: SearchQuery,
  ): CandidateRecord[] {
    return candidates.filter((candidate) => {
      if (
        typeof query.radiusKm === 'number' &&
        candidate.distanceKm !== null &&
        candidate.distanceKm > query.radiusKm
      ) {
        return false;
      }

      if (query.priceBand) {
        const allowed = PRICE_BAND_MODELS[query.priceBand];
        if (!allowed.includes(candidate.result.pricingModel)) {
          return false;
        }
      }

      if (typeof query.minRating === 'number') {
        const rating = candidate.result.ratingAverage;
        if (rating === null || rating < query.minRating) {
          return false;
        }
      }

      if (query.verifiedOnly && candidate.result.verificationBadges.length === 0) {
        return false;
      }

      if (query.language) {
        const needle = query.language.trim().toLowerCase();
        const hit = candidate.result.languages.some(
          (lang) => lang.toLowerCase() === needle || lang.toLowerCase().startsWith(needle),
        );
        if (!hit) {
          return false;
        }
      }

      if (query.vehicleClass && candidate.result.categorySlug === 'car_drivers') {
        const permitted = candidate.result.extraProfile?.permittedVehicleTypes;
        if (!driverMatchesRequestedVehicleClass(permitted, query.vehicleClass)) {
          return false;
        }
      }

      return true;
    });
  }

  private async loadPartnerEnrichments(
    partnerIds: string[],
    now: Date,
  ): Promise<Map<string, PartnerEnrichment>> {
    const map = new Map<string, PartnerEnrichment>();
    for (const id of partnerIds) {
      map.set(id, {
        badges: [],
        availabilityStatus: 'unknown',
        lastUpdatedAt: null,
        isStale: false,
        languages: [],
        ratingAverage: null,
      });
    }

    if (partnerIds.length === 0) {
      return map;
    }

    const manager = this.listingRepository.manager as
      | { query?: (sql: string, params?: unknown[]) => Promise<unknown> }
      | undefined;
    if (!manager?.query) {
      return map;
    }

    try {
      const badgeRows = (await manager.query(
        `
        SELECT vc.partner_id AS partner_id, vd.evidence_type AS evidence_type
        FROM verification_cases vc
        INNER JOIN verification_documents vd ON vd.verification_case_id = vc.id
        WHERE vc.partner_id = ANY($1::uuid[])
          AND vc.status = 'approved'
          AND vd.authenticity_status = 'verified'
        `,
        [partnerIds],
      )) as Array<{ partner_id: string; evidence_type: string }>;

      const byPartnerEvidence = new Map<string, string[]>();
      for (const row of badgeRows) {
        const list = byPartnerEvidence.get(row.partner_id) ?? [];
        list.push(row.evidence_type);
        byPartnerEvidence.set(row.partner_id, list);
      }
      for (const [partnerId, types] of byPartnerEvidence) {
        const entry = map.get(partnerId);
        if (entry) {
          entry.badges = buildVerificationBadges(types);
        }
      }

      const snapshotRows = (await manager.query(
        `
        SELECT DISTINCT ON (owner_id)
          owner_id AS partner_id,
          status,
          source,
          last_updated_at
        FROM availability_snapshots
        WHERE owner_type = 'partner'
          AND owner_id = ANY($1::uuid[])
        ORDER BY owner_id, last_updated_at DESC
        `,
        [partnerIds],
      )) as Array<{
        partner_id: string;
        status: AvailabilityStatus;
        source: AvailabilitySource;
        last_updated_at: Date | string;
      }>;

      for (const row of snapshotRows) {
        const entry = map.get(row.partner_id);
        if (!entry) continue;
        const lastUpdatedAt =
          row.last_updated_at instanceof Date
            ? row.last_updated_at
            : new Date(row.last_updated_at);
        const truth = resolveAvailabilityTruthLabel(
          row.status,
          row.source,
          lastUpdatedAt,
          now,
        );
        entry.availabilityStatus = truth.status;
        entry.isStale = truth.isStale;
        entry.lastUpdatedAt = lastUpdatedAt.toISOString();
      }
    } catch {
      // Enrichment is best-effort — search still returns core listing fields.
    }

    return map;
  }

  private coerceFiniteNumber(value: unknown): number | undefined {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    return undefined;
  }

  private async resolveLocation(
    location: LocationInput,
  ): Promise<{ coords: GeocodedPoint | null; pincode: string | null }> {
    // Query-string lat/lng may arrive as strings when ValidationPipe metatype transform is skipped.
    const lat = this.coerceFiniteNumber(location.lat);
    const lng = this.coerceFiniteNumber(location.lng);
    const hasLat = lat !== undefined;
    const hasLng = lng !== undefined;
    const pincode = location.pincode?.trim() || null;
    const city = location.city?.trim() || undefined;
    const area = location.area?.trim() || undefined;
    const address = location.address?.trim() || area || undefined;

    if (hasLat !== hasLng) {
      throw new BadRequestException({
        code: 'INVALID_LOCATION',
        message: 'Both lat and lng must be provided together',
        correlationId: crypto.randomUUID(),
      });
    }

    if (!hasLat && !pincode && !city && !address) {
      throw new BadRequestException({
        code: 'INVALID_LOCATION',
        message: 'Location input requires lat/lng, pincode, city, area, or address',
        correlationId: crypto.randomUUID(),
      });
    }

    let coords: GeocodedPoint | null =
      hasLat && hasLng ? { lat: lat!, lng: lng! } : null;

    if (!coords && (city || address)) {
      coords = await this.geocodingProvider.geocode({
        city,
        pincode: pincode ?? undefined,
        address,
      });
    }

    return { coords, pincode };
  }

  private parseLanguages(onboardingData: RawSearchRow['partner_onboarding_data']): string[] {
    let data: Record<string, unknown> | null = null;
    if (typeof onboardingData === 'string') {
      try {
        data = JSON.parse(onboardingData) as Record<string, unknown>;
      } catch {
        return [];
      }
    } else if (onboardingData && typeof onboardingData === 'object') {
      data = onboardingData;
    }
    const raw = data?.languages;
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }

  private deduplicateCandidates(
    rows: RawSearchRow[],
    enrichments: Map<string, PartnerEnrichment>,
  ): CandidateRecord[] {
    const byListing = new Map<string, CandidateRecord>();

    for (const row of rows) {
      const coverageScore =
        row.coverage_type === 'polygon' || row.coverage_type === 'pincode' ? 1.0 : 0.8;
      const distanceKm =
        row.distance_km !== null && row.distance_km !== undefined
          ? Number(row.distance_km)
          : null;
      const updatedAtMs =
        row.updated_at instanceof Date
          ? row.updated_at.getTime()
          : new Date(row.updated_at).getTime();
      const enrichment = enrichments.get(row.partner_id);
      const languages = this.parseLanguages(row.partner_onboarding_data);
      const lastUpdatedAt =
        enrichment?.lastUpdatedAt ??
        (Number.isFinite(updatedAtMs) ? new Date(updatedAtMs).toISOString() : null);

      const existing = byListing.get(row.listing_id);
      if (existing) {
        if (coverageScore > existing.coverageScore) {
          existing.coverageScore = coverageScore;
        }
        if (
          distanceKm !== null &&
          (existing.distanceKm === null || distanceKm < existing.distanceKm)
        ) {
          existing.distanceKm = distanceKm;
          existing.result.distanceKm = distanceKm;
        }
        continue;
      }

      const extraProfileRaw = parseExtraProfile(row.extra_profile);
      const extraProfile = sanitizeExtraProfileForSearch(row.category_slug, extraProfileRaw);
      const offerType =
        row.category_slug === 'car_drivers' &&
        (extraProfileRaw.offerType === 'driver_only' ||
          extraProfileRaw.offerType === 'vehicle_included')
          ? extraProfileRaw.offerType
          : row.category_slug === 'photographers' &&
              (extraProfileRaw.offerType === 'photographer_only' ||
                extraProfileRaw.offerType === 'photo_video_package')
            ? extraProfileRaw.offerType
            : row.category_slug === 'interior_designers' &&
                (extraProfileRaw.offerType === 'consultation_only' ||
                  extraProfileRaw.offerType === 'design_and_execution')
              ? extraProfileRaw.offerType
              : null;

      byListing.set(row.listing_id, {
        listingId: row.listing_id,
        isEligible: row.partner_status === 'approved',
        coverageScore,
        updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
        distanceKm: distanceKm !== null && Number.isFinite(distanceKm) ? distanceKm : null,
        leadSlaMinutes: row.lead_sla_minutes,
        isSponsored: false,
        organizationId: row.partner_organization_id ?? null,
        result: {
          listingId: row.listing_id,
          partnerId: row.partner_id,
          partnerDisplayName: row.partner_display_name,
          categoryId: row.category_id,
          categorySlug: row.category_slug,
          subcategory: row.subcategory,
          title: row.title,
          description: row.description,
          pricingModel: row.pricing_model,
          pricingLabel: row.pricing_label,
          leadSlaMinutes: row.lead_sla_minutes,
          offeredContactMethods: row.offered_contact_methods ?? [],
          isSponsored: false,
          distanceKm: distanceKm !== null && Number.isFinite(distanceKm) ? distanceKm : null,
          verificationBadges: enrichment?.badges ?? [],
          availabilityStatus: enrichment?.availabilityStatus ?? 'unknown',
          lastUpdatedAt,
          isStale: enrichment?.isStale ?? false,
          languages: enrichment?.languages?.length
            ? enrichment.languages
            : Array.isArray(extraProfileRaw.languages)
              ? (extraProfileRaw.languages as string[])
              : languages,
          ratingAverage: enrichment?.ratingAverage ?? null,
          offerType,
          extraProfile,
          emergencyNumbers:
            row.category_slug === 'ambulance' ? { ...AMBULANCE_EMERGENCY_NUMBERS } : null,
          branches: row.category_slug === 'hospital' ? [] : null,
        },
      });
    }

    return Array.from(byListing.values());
  }

  /**
   * Attach organization branches to hospital search results (Req 37.4).
   * Branch totalBeds is static capacity only — never live availability.
   */
  private async attachHospitalBranches(
    results: ProviderSearchResult[],
    pageMeta: Array<{ listingId: string; organizationId: string | null; categorySlug: string }>,
  ): Promise<void> {
    const orgByListing = new Map<string, string>();
    const orgIds = new Set<string>();
    for (const meta of pageMeta) {
      if (meta.categorySlug !== 'hospital' || !meta.organizationId) continue;
      orgByListing.set(meta.listingId, meta.organizationId);
      orgIds.add(meta.organizationId);
    }
    if (orgIds.size === 0) return;

    const manager = this.listingRepository.manager as
      | { query?: (sql: string, params?: unknown[]) => Promise<unknown> }
      | undefined;
    if (!manager?.query) return;

    try {
      const rows = (await manager.query(
        `
        SELECT
          id,
          organization_id,
          name,
          address_line1,
          city,
          state,
          pincode,
          contact_e164,
          total_beds
        FROM organization_branches
        WHERE organization_id = ANY($1::uuid[])
          AND is_active = true
        ORDER BY name ASC
        `,
        [[...orgIds]],
      )) as Array<{
        id: string;
        organization_id: string;
        name: string;
        address_line1: string | null;
        city: string | null;
        state: string | null;
        pincode: string | null;
        contact_e164: string | null;
        total_beds: number | null;
      }>;

      const byOrg = new Map<string, HospitalBranchSummary[]>();
      for (const row of rows) {
        const branch: HospitalBranchSummary = {
          id: row.id,
          name: row.name,
          addressLine1: row.address_line1,
          city: row.city,
          state: row.state,
          pincode: row.pincode,
          contactE164: row.contact_e164,
          totalBeds: typeof row.total_beds === 'number' ? row.total_beds : null,
        };
        const list = byOrg.get(row.organization_id) ?? [];
        list.push(branch);
        byOrg.set(row.organization_id, list);
      }

      for (const result of results) {
        if (result.categorySlug !== 'hospital') {
          result.branches = null;
          continue;
        }
        const orgId = orgByListing.get(result.listingId);
        result.branches = orgId ? (byOrg.get(orgId) ?? []) : [];
      }
    } catch {
      // Branch enrichment is best-effort — hospital listing info still returns.
    }
  }
}
