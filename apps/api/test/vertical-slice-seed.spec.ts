import { describe, it, expect, vi } from 'vitest';
import { User } from '../src/auth/entities/user.entity';
import { ServiceCategory } from '../src/catalog/entities/service-category.entity';
import { ServiceListing } from '../src/catalog/entities/service-listing.entity';
import { Organization } from '../src/partner/entities/organization.entity';
import { OrganizationBranch } from '../src/partner/entities/organization-branch.entity';
import { Partner } from '../src/partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../src/partner/entities/partner-service-enrollment.entity';
import {
  DEMO_CUSTOMERS,
  DEMO_NOT_REAL_PREFIX,
  DEMO_PARTNER_LISTINGS,
  DEMO_PHONE_RANGE,
  DEMO_UNLISTED_PARTNER,
  SIRCILLA_DEMO_POINT,
  VERTICAL_SLICE_CUSTOMERS,
  VERTICAL_SLICE_LISTINGS,
  VERTICAL_SLICE_PARTNERS,
  phoneInDemoRange,
  seedVerticalSlice,
} from '../src/seeds/vertical-slice.seed';

function ringContains(wkt: string, lng: number, lat: number): boolean {
  const body = wkt.replace(/^SRID=\d+;POLYGON\(\(/, '').replace(/\)\)$/, '');
  const points = body.split(',').map((pair) => {
    const [x, y] = pair.trim().split(/\s+/).map(Number);
    return { lng: x ?? NaN, lat: y ?? NaN };
  });
  const lngs = points.map((p) => p.lng);
  const lats = points.map((p) => p.lat);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
}

const EXPECTED_PARTNER_USERS = DEMO_PARTNER_LISTINGS.length + 1; // + unlisted
const EXPECTED_USERS = DEMO_CUSTOMERS.length + EXPECTED_PARTNER_USERS;

describe('Task 28: Vertical slice seed data (expanded E2E roster)', () => {
  it('defines DEMO customers, partners across categories, and Sircilla listings in the reserved phone range', () => {
    expect(VERTICAL_SLICE_CUSTOMERS).toHaveLength(3);
    expect(VERTICAL_SLICE_PARTNERS.length).toBe(EXPECTED_PARTNER_USERS);
    expect(VERTICAL_SLICE_LISTINGS.length).toBe(DEMO_PARTNER_LISTINGS.length);
    expect(VERTICAL_SLICE_LISTINGS.map((l) => l.categorySlug)).toEqual(
      expect.arrayContaining([
        'electrical',
        'plumbing',
        'cleaning',
        'car_drivers',
        'ambulance',
        'hospital',
        'paint_artists',
        'photographers',
        'interior_designers',
      ]),
    );

    const phones = [
      ...VERTICAL_SLICE_CUSTOMERS.map((c) => c.phoneE164),
      ...VERTICAL_SLICE_PARTNERS.map((p) => p.phoneE164),
    ];
    expect(new Set(phones).size).toBe(phones.length);
    for (const phone of phones) {
      expect(phoneInDemoRange(phone)).toBe(true);
      expect(phone >= DEMO_PHONE_RANGE.min && phone <= DEMO_PHONE_RANGE.max).toBe(true);
    }

    for (const partner of VERTICAL_SLICE_PARTNERS) {
      expect(partner.displayName.startsWith(DEMO_NOT_REAL_PREFIX)).toBe(true);
    }
    for (const listing of VERTICAL_SLICE_LISTINGS) {
      expect(listing.title.startsWith(DEMO_NOT_REAL_PREFIX)).toBe(true);
      expect(ringContains(listing.polygonWkt, SIRCILLA_DEMO_POINT.lng, SIRCILLA_DEMO_POINT.lat)).toBe(
        true,
      );
    }

    const identityText = JSON.stringify({
      names: [
        ...VERTICAL_SLICE_CUSTOMERS.map((c) => c.fullName),
        ...VERTICAL_SLICE_PARTNERS.map((p) => p.displayName),
        ...VERTICAL_SLICE_LISTINGS.map((l) => l.title),
      ],
      polygons: VERTICAL_SLICE_LISTINGS.map((l) => l.polygonWkt),
    });
    expect(identityText).not.toMatch(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/);
    expect(identityText.toLowerCase()).not.toMatch(/aadhaar|gstin|diagnosis|prescription|medical/);
  });

  it('inserts demo users, partners, listings, approved enrollments, and polygons idempotently', async () => {
    const users = new Map<string, User>();
    const partners = new Map<string, Partner>();
    const listings = new Map<string, ServiceListing>();
    const enrollments = new Map<string, PartnerServiceEnrollment>();
    const areas = new Set<string>();
    let seq = 1;

    const userRepo = {
      findOne: vi.fn(async ({ where }: { where: { phoneE164: string } }) => users.get(where.phoneE164) ?? null),
      create: vi.fn((data: Partial<User>) => ({ ...data }) as User),
      save: vi.fn(async (user: User) => {
        const saved = { ...user, id: user.id ?? `user-${seq++}` } as User;
        users.set(saved.phoneE164, saved);
        return saved;
      }),
    };

    const partnerRepo = {
      findOne: vi.fn(async ({ where }: { where: { userId: string } }) => {
        for (const partner of partners.values()) {
          if (partner.userId === where.userId) return partner;
        }
        return null;
      }),
      create: vi.fn((data: Partial<Partner>) => ({ ...data }) as Partner),
      save: vi.fn(async (partner: Partner) => {
        const saved = { ...partner, id: partner.id ?? `partner-${seq++}` } as Partner;
        partners.set(saved.id, saved);
        return saved;
      }),
    };

    const categoryRepo = {
      findOne: vi.fn(async ({ where }: { where: { slug: string } }) => {
        return { id: `cat-${where.slug}`, slug: where.slug } as ServiceCategory;
      }),
    };

    const listingRepo = {
      findOne: vi.fn(async ({ where }: { where: { partnerId: string; categoryId: string } }) => {
        return listings.get(`${where.partnerId}:${where.categoryId}`) ?? null;
      }),
      create: vi.fn((data: Partial<ServiceListing>) => ({ ...data }) as ServiceListing),
      save: vi.fn(async (listing: ServiceListing) => {
        const saved = { ...listing, id: listing.id ?? `listing-${seq++}` } as ServiceListing;
        listings.set(`${saved.partnerId}:${saved.categoryId}`, saved);
        return saved;
      }),
    };

    const enrollmentRepo = {
      findOne: vi.fn(async ({ where }: { where: { partnerId: string; categoryId: string } }) => {
        return enrollments.get(`${where.partnerId}:${where.categoryId}`) ?? null;
      }),
      create: vi.fn((data: Partial<PartnerServiceEnrollment>) => ({ ...data }) as PartnerServiceEnrollment),
      save: vi.fn(async (enrollment: PartnerServiceEnrollment) => {
        const saved = {
          ...enrollment,
          id: enrollment.id ?? `enrollment-${seq++}`,
        } as PartnerServiceEnrollment;
        enrollments.set(`${saved.partnerId}:${saved.categoryId}`, saved);
        return saved;
      }),
    };

    const orgs = new Map<string, Organization>();
    const branches = new Map<string, OrganizationBranch>();

    const orgRepo = {
      findOne: vi.fn(async ({ where }: { where: { id: string } }) => orgs.get(where.id) ?? null),
      create: vi.fn((data: Partial<Organization>) => ({ ...data }) as Organization),
      save: vi.fn(async (org: Organization) => {
        const saved = { ...org, id: org.id ?? `org-${seq++}` } as Organization;
        orgs.set(saved.id, saved);
        return saved;
      }),
    };

    const branchRepo = {
      findOne: vi.fn(
        async ({ where }: { where: { organizationId: string; name: string } }) =>
          branches.get(`${where.organizationId}:${where.name}`) ?? null,
      ),
      create: vi.fn((data: Partial<OrganizationBranch>) => ({ ...data }) as OrganizationBranch),
      save: vi.fn(async (branch: OrganizationBranch) => {
        const saved = { ...branch, id: branch.id ?? `branch-${seq++}` } as OrganizationBranch;
        branches.set(`${saved.organizationId}:${saved.name}`, saved);
        return saved;
      }),
    };

    const dataSource = {
      getRepository: (entity: unknown) => {
        if (entity === User) return userRepo;
        if (entity === Partner) return partnerRepo;
        if (entity === ServiceCategory) return categoryRepo;
        if (entity === ServiceListing) return listingRepo;
        if (entity === PartnerServiceEnrollment) return enrollmentRepo;
        if (entity === Organization) return orgRepo;
        if (entity === OrganizationBranch) return branchRepo;
        throw new Error('Unexpected entity');
      },
      query: vi.fn(async (sql: string, params: unknown[]) => {
        const listingId = String(params[0]);
        if (sql.includes('SELECT id FROM service_areas')) {
          return areas.has(listingId) ? [{ id: `area-${listingId}` }] : [];
        }
        if (sql.includes('INSERT INTO service_areas')) {
          expect(String(params[1])).toContain('POLYGON');
          areas.add(listingId);
          return [{ id: `area-${listingId}` }];
        }
        if (sql.includes('UPDATE service_areas')) {
          expect(areas.has(listingId)).toBe(true);
          expect(String(params[1])).toContain('POLYGON');
          return [];
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      }),
    };

    const first = await seedVerticalSlice(dataSource as any);
    expect(first).toEqual({
      customersSeeded: DEMO_CUSTOMERS.length,
      partnersSeeded: EXPECTED_PARTNER_USERS,
      listingsSeeded: DEMO_PARTNER_LISTINGS.length,
      areasSeeded: DEMO_PARTNER_LISTINGS.length,
      enrollmentsSeeded: DEMO_PARTNER_LISTINGS.length,
    });
    expect(users.size).toBe(EXPECTED_USERS);
    expect([...users.values()].filter((u) => u.role === 'customer')).toHaveLength(
      DEMO_CUSTOMERS.length,
    );
    expect([...users.values()].filter((u) => u.role === 'partner')).toHaveLength(
      EXPECTED_PARTNER_USERS,
    );
    expect([...listings.values()].every((l) => l.isPublished)).toBe(true);
    expect(enrollments.size).toBe(DEMO_PARTNER_LISTINGS.length);
    expect([...enrollments.values()].every((e) => e.status === 'approved')).toBe(true);
    expect(users.has(DEMO_UNLISTED_PARTNER.phoneE164)).toBe(true);

    const second = await seedVerticalSlice(dataSource as any);
    expect(second).toEqual({
      customersSeeded: 0,
      partnersSeeded: 0,
      listingsSeeded: 0,
      areasSeeded: 0,
      enrollmentsSeeded: 0,
    });
    expect(users.size).toBe(EXPECTED_USERS);
    expect(listings.size).toBe(DEMO_PARTNER_LISTINGS.length);
    expect(enrollments.size).toBe(DEMO_PARTNER_LISTINGS.length);
    expect(areas.size).toBe(DEMO_PARTNER_LISTINGS.length);
  });
});
