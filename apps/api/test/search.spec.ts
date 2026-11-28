import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { SearchService } from '../src/search/search.service';
import { SearchController } from '../src/search/search.controller';
import { GEOCODING_PROVIDER, StubGeocodingProvider } from '../src/search/geocoding.provider';
import {
  RankableCandidate,
  decodeSearchCursor,
  encodeSearchCursor,
  rankProviders,
} from '../src/search/ranking';

interface QueryWhereCall {
  sql: string;
  params?: Record<string, unknown>;
}

function createMockQueryBuilder(rows: Record<string, unknown>[] = []) {
  const calls = {
    where: [] as QueryWhereCall[],
    andWhere: [] as QueryWhereCall[],
    parameters: {} as Record<string, unknown>,
    select: [] as string[],
  };

  const qb: Record<string, any> = {
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn((cols: string[]) => {
      calls.select.push(...cols);
      return qb;
    }),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn((sql: string, params?: Record<string, unknown>) => {
      calls.where.push({ sql, params });
      return qb;
    }),
    andWhere: vi.fn((sql: string, params?: Record<string, unknown>) => {
      calls.andWhere.push({ sql, params });
      return qb;
    }),
    setParameters: vi.fn((params: Record<string, unknown>) => {
      Object.assign(calls.parameters, params);
      return qb;
    }),
    setParameter: vi.fn((key: string, val: unknown) => {
      calls.parameters[key] = val;
      return qb;
    }),
    getRawMany: vi.fn().mockResolvedValue(rows),
    __calls: calls,
  };

  return qb;
}

describe('SearchService & SearchController (Task 20)', () => {
  let mockQb: ReturnType<typeof createMockQueryBuilder>;
  let mockListingRepo: { createQueryBuilder: ReturnType<typeof vi.fn> };
  let searchService: SearchService;

  const sampleRows = [
    {
      listing_id: '11111111-1111-4111-8111-111111111111',
      partner_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      partner_display_name: '[DEMO] Spark Electricals',
      partner_status: 'approved',
      partner_onboarding_data: { languages: ['en', 'hi'] },
      category_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      category_slug: 'electrical',
      subcategory: 'wiring',
      title: 'Home Wiring & MCB Repair',
      description: 'Certified residential electricians',
      pricing_model: 'fixed_quote',
      pricing_label: 'Starts at ₹299',
      lead_sla_minutes: 15,
      offered_contact_methods: ['call', 'callback'],
      updated_at: new Date('2026-11-25T10:00:00Z'),
      coverage_type: 'radius',
      distance_km: 2.5,
    },
    {
      listing_id: '22222222-2222-4222-8222-222222222222',
      partner_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      partner_display_name: '[DEMO] VoltCare Services',
      partner_status: 'approved',
      partner_onboarding_data: { languages: ['en'] },
      category_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      category_slug: 'electrical',
      subcategory: null,
      title: '24x7 Emergency Electrician',
      description: 'Fast dispatch',
      pricing_model: 'inspection',
      pricing_label: '₹199 visit',
      lead_sla_minutes: 45,
      offered_contact_methods: ['callback'],
      updated_at: new Date('2026-11-20T10:00:00Z'),
      coverage_type: 'polygon',
      distance_km: 5.0,
    },
    {
      listing_id: '33333333-3333-4333-8333-333333333333',
      partner_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      partner_display_name: '[DEMO] GridPro',
      partner_status: 'pending',
      partner_onboarding_data: {},
      category_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      category_slug: 'electrical',
      subcategory: null,
      title: 'Industrial Panel Maintenance',
      description: null,
      pricing_model: 'quote',
      pricing_label: null,
      lead_sla_minutes: 60,
      offered_contact_methods: ['call'],
      updated_at: new Date('2026-11-15T10:00:00Z'),
      coverage_type: 'pincode',
      distance_km: null,
    },
  ];

  beforeEach(() => {
    mockQb = createMockQueryBuilder(sampleRows);
    mockListingRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(mockQb),
    };
    searchService = new SearchService(
      mockListingRepo as any,
      new StubGeocodingProvider(),
    );
  });

  it('filters by is_published = true and uses PostGIS ST_DWithin / ST_Intersects for lat/lng', async () => {
    const res = await searchService.searchProviders(
      {
        category: 'electrical',
        location: { lat: 12.9716, lng: 77.5946 },
      },
      new Date('2026-11-26T00:00:00Z').getTime(),
    );

    expect(mockQb.__calls.where).toContainEqual({
      sql: 'listing.is_published = :isPublished',
      params: { isPublished: true },
    });

    const spatialWhere = (mockQb.__calls.andWhere as QueryWhereCall[]).find(
      (c) => c.sql.includes('ST_Intersects') && c.sql.includes('ST_DWithin'),
    );
    expect(spatialWhere).toBeDefined();
    expect(mockQb.__calls.parameters.lat).toBe(12.9716);
    expect(mockQb.__calls.parameters.lng).toBe(77.5946);
    expect(res.results).toHaveLength(3);
  });

  it('supports pincode, city, and address LocationInput variants', async () => {
    await searchService.searchProviders({
      category: 'electrical',
      location: { pincode: '560001' },
    });
    const pincodeWhere = (mockQb.__calls.andWhere as QueryWhereCall[]).find((c) =>
      c.sql.includes('ANY(area.pincodes)'),
    );
    expect(pincodeWhere).toBeDefined();
    expect(mockQb.__calls.parameters.pincode).toBe('560001');

    mockQb = createMockQueryBuilder(sampleRows);
    mockListingRepo.createQueryBuilder.mockReturnValue(mockQb);
    const cityRes = await searchService.searchProviders({
      category: 'electrical',
      location: { city: 'Bengaluru' },
    });
    expect(mockQb.__calls.parameters.lat).toBe(12.9716);
    expect(cityRes.results.length).toBeGreaterThan(0);

    const unknownRes = await searchService.searchProviders({
      category: 'electrical',
      location: { address: 'Unknown Hamlet 42' },
    });
    expect(unknownRes.results).toEqual([]);
    expect(unknownRes.hasMore).toBe(false);
    expect(unknownRes.nextCursor).toBeNull();
  });

  it('implements opaque cursor pagination encoding (rankScore, listingId)', async () => {
    const fixedNow = new Date('2026-11-26T00:00:00Z').getTime();

    const page1 = await searchService.searchProviders(
      {
        category: 'electrical',
        location: { lat: 12.9716, lng: 77.5946 },
        limit: 2,
      },
      fixedNow,
    );

    expect(page1.results).toHaveLength(2);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();

    const decoded = decodeSearchCursor(page1.nextCursor!);
    expect(decoded).toEqual({
      rankScore: page1.results[1]!.rankScore,
      listingId: page1.results[1]!.listingId,
    });

    const page2 = await searchService.searchProviders(
      {
        category: 'electrical',
        location: { lat: 12.9716, lng: 77.5946 },
        cursor: page1.nextCursor!,
        limit: 2,
      },
      fixedNow,
    );

    expect(page2.results).toHaveLength(1);
    expect(page2.hasMore).toBe(false);
    expect(page2.nextCursor).toBeNull();
    expect(page2.results[0]!.listingId).not.toBe(page1.results[0]!.listingId);
    expect(page2.results[0]!.listingId).not.toBe(page1.results[1]!.listingId);
  });

  it('rejects malformed pagination cursors with 400 INVALID_CURSOR', async () => {
    await expect(
      searchService.searchProviders({
        category: 'electrical',
        location: { lat: 12.9716, lng: 77.5946 },
        cursor: 'not-a-valid-cursor!!!',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('exposes unauthenticated GET /v1/search/providers with no phone_e164 and no GPS coordinates', async () => {
    const searchProviders = vi.fn((query: unknown, now?: number) =>
      searchService.searchProviders(query as never, now),
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [SearchController],
      providers: [
        { provide: SearchService, useValue: { searchProviders } },
        { provide: GEOCODING_PROVIDER, useClass: StubGeocodingProvider },
      ],
    }).compile();

    const app: INestApplication = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    const response = await request(app.getHttpServer())
      .get('/v1/search/providers')
      .query({ category: 'electrical', lat: 12.9716, lng: 77.5946, limit: 10 });

    if (response.status !== 200) {
      throw new Error(
        `Expected 200, got ${response.status}: ${JSON.stringify(response.body)}; call=${JSON.stringify(searchProviders.mock.calls[0])}`,
      );
    }

    expect(response.body.results).toHaveLength(3);
    expect(response.body.results[0]).toHaveProperty('verificationBadges');
    expect(response.body.results[0]).toHaveProperty('availabilityStatus');
    expect(response.body.results[0]).toHaveProperty('lastUpdatedAt');
    expect(response.body.results[0]).toHaveProperty('isStale');
    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain('phone_e164');
    expect(serialized).not.toContain('phoneE164');
    expect(serialized).not.toContain('originPoint');
    expect(serialized).not.toContain('origin_point');
    expect(serialized).not.toContain('"geom"');
    expect(serialized).not.toContain('"latitude"');
    expect(serialized).not.toContain('"longitude"');
    // Provider GPS must stay out of payloads; distanceKm is the only proximity signal.
    for (const result of response.body.results) {
      expect(result).not.toHaveProperty('lat');
      expect(result).not.toHaveProperty('lng');
    }

    await app.close();
  });

  describe('Property 20.1: Search ranking determinism', () => {
    function mulberry32(seed: number) {
      let a = seed;
      return () => {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    it('produces the exact same ordered result on repeated calls for 100 random provider sets', () => {
      const rand = mulberry32(20261126);
      const referenceNowMs = 1_795_680_000_000;

      for (let trial = 0; trial < 100; trial++) {
        const count = Math.floor(rand() * 25) + 1;
        const candidates: RankableCandidate[] = [];
        for (let i = 0; i < count; i++) {
          candidates.push({
            listingId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
            isEligible: rand() > 0.2,
            coverageScore: rand(),
            updatedAtMs: referenceNowMs - Math.floor(rand() * 90) * 86_400_000,
            distanceKm: rand() > 0.15 ? rand() * 50 : null,
            leadSlaMinutes: rand() > 0.2 ? Math.floor(rand() * 120) + 5 : null,
            qualityScore: rand(),
            isSponsored: rand() > 0.85,
          });
        }

        const shuffled = [...candidates].sort(() => rand() - 0.5);

        const run1 = rankProviders(candidates, referenceNowMs);
        const run2 = rankProviders(candidates, referenceNowMs);
        const run3 = rankProviders(shuffled, referenceNowMs);

        expect(run1.map((r) => [r.candidate.listingId, r.rankScore])).toEqual(
          run2.map((r) => [r.candidate.listingId, r.rankScore]),
        );
        expect(run1.map((r) => [r.candidate.listingId, r.rankScore])).toEqual(
          run3.map((r) => [r.candidate.listingId, r.rankScore]),
        );

        for (let i = 1; i < run1.length; i++) {
          const prev = run1[i - 1]!;
          const curr = run1[i]!;
          const validOrder =
            prev.rankScore > curr.rankScore ||
            (prev.rankScore === curr.rankScore &&
              prev.candidate.listingId.localeCompare(curr.candidate.listingId) <= 0);
          expect(validOrder).toBe(true);
        }

        const first = run1[0];
        if (first) {
          const cursor = encodeSearchCursor({
            rankScore: first.rankScore,
            listingId: first.candidate.listingId,
          });
          expect(decodeSearchCursor(cursor)).toEqual({
            rankScore: first.rankScore,
            listingId: first.candidate.listingId,
          });
        }
      }
    });
  });
});
