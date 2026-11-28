import { DataSource, Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { ServiceCategory } from '../catalog/entities/service-category.entity';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { Organization } from '../partner/entities/organization.entity';
import { OrganizationBranch } from '../partner/entities/organization-branch.entity';
import { Partner } from '../partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';
import {
  DEMO_HOSPITAL_GREENFIELD_PROFILE,
  DEMO_HOSPITAL_LOTUS_PROFILE,
} from '../catalog/hospital-profile';
import {
  DEMO_CUSTOMERS,
  DEMO_NOT_REAL_PREFIX,
  DEMO_PARTNER_LISTINGS,
  DEMO_PHONE_RANGE,
  DEMO_UNLISTED_PARTNER,
  HYDERABAD_DEMO_POINT,
  SIRCILLA_DEMO_POINT,
  phoneInDemoRange,
} from './demo-roster';

export {
  DEMO_CUSTOMERS,
  DEMO_NOT_REAL_PREFIX,
  DEMO_PARTNER_LISTINGS,
  DEMO_PHONE_RANGE,
  DEMO_UNLISTED_PARTNER,
  HYDERABAD_DEMO_POINT,
  SIRCILLA_DEMO_POINT,
  phoneInDemoRange,
};

/** @deprecated Use DEMO_CUSTOMERS — kept for older imports */
export const VERTICAL_SLICE_CUSTOMERS = DEMO_CUSTOMERS.map((c) => ({
  phoneE164: c.phoneE164,
  fullName: c.fullName,
  role: 'customer' as const,
}));

/** @deprecated Use DEMO_PARTNER_LISTINGS + DEMO_UNLISTED_PARTNER */
export const VERTICAL_SLICE_PARTNERS = [
  ...DEMO_PARTNER_LISTINGS.map((p) => ({
    phoneE164: p.phoneE164,
    displayName: p.displayName,
  })),
  DEMO_UNLISTED_PARTNER,
];

/** @deprecated Use DEMO_PARTNER_LISTINGS */
export const VERTICAL_SLICE_LISTINGS = DEMO_PARTNER_LISTINGS.map((p) => ({
  partnerPhoneE164: p.phoneE164,
  categorySlug: p.categorySlug,
  title: p.title,
  polygonWkt: p.polygonWkt,
}));

export interface VerticalSliceSeedResult {
  customersSeeded: number;
  partnersSeeded: number;
  listingsSeeded: number;
  areasSeeded: number;
  enrollmentsSeeded: number;
}

/**
 * Idempotent DEMO vertical slice for E2E:
 * customers, partners across all categories, published Sircilla listings + areas,
 * approved enrollments. No real government IDs / medical PII (Req 63.5 / 63.6).
 */
export async function seedVerticalSlice(dataSource: DataSource): Promise<VerticalSliceSeedResult> {
  const userRepo = dataSource.getRepository(User);
  const partnerRepo = dataSource.getRepository(Partner);
  const categoryRepo = dataSource.getRepository(ServiceCategory);
  const listingRepo = dataSource.getRepository(ServiceListing);
  const enrollmentRepo = dataSource.getRepository(PartnerServiceEnrollment);

  const result: VerticalSliceSeedResult = {
    customersSeeded: 0,
    partnersSeeded: 0,
    listingsSeeded: 0,
    areasSeeded: 0,
    enrollmentsSeeded: 0,
  };

  for (const item of DEMO_CUSTOMERS) {
    if (!phoneInDemoRange(item.phoneE164)) {
      throw new Error(`Customer phone ${item.phoneE164} outside DEMO range`);
    }
    if (await upsertUser(userRepo, item.phoneE164, item.fullName, 'customer')) {
      result.customersSeeded += 1;
    }
  }

  const partnersByPhone = new Map<string, Partner>();
  const partnerDefs = [
    ...DEMO_PARTNER_LISTINGS.map((p) => ({
      phoneE164: p.phoneE164,
      displayName: p.displayName,
    })),
    DEMO_UNLISTED_PARTNER,
  ];

  for (const item of partnerDefs) {
    if (!phoneInDemoRange(item.phoneE164)) {
      throw new Error(`Partner phone ${item.phoneE164} outside DEMO range`);
    }
    await upsertUser(userRepo, item.phoneE164, item.displayName, 'partner');
    const user = await userRepo.findOne({ where: { phoneE164: item.phoneE164 } });
    if (!user) {
      throw new Error(`Demo partner user ${item.phoneE164} was not seeded`);
    }

    let partner = await partnerRepo.findOne({ where: { userId: user.id } });
    if (!partner) {
      partner = await partnerRepo.save(
        partnerRepo.create({
          userId: user.id,
          partnerType: item.phoneE164.startsWith('+91999990004') ? 'organization' : 'individual',
          displayName: item.displayName,
          status: 'approved',
          onboardingStep: 'consent',
          consentAcceptedAt: new Date('2026-01-01T00:00:00.000Z'),
        }),
      );
      result.partnersSeeded += 1;
    }
    partnersByPhone.set(item.phoneE164, partner);
  }

  for (const item of DEMO_PARTNER_LISTINGS) {
    const category = await categoryRepo.findOne({ where: { slug: item.categorySlug } });
    if (!category) {
      throw new Error(
        `Category '${item.categorySlug}' is missing. Run catalog seed before the vertical slice seed.`,
      );
    }

    const partner = partnersByPhone.get(item.phoneE164);
    if (!partner) {
      throw new Error(`Demo partner ${item.phoneE164} was not seeded`);
    }

    let listing = await listingRepo.findOne({
      where: { partnerId: partner.id, categoryId: category.id },
    });

    const description = [
      `${DEMO_NOT_REAL_PREFIX} invented Sircilla listing for E2E.`,
      `Flow: ${item.flowKind}.`,
      `Demo public contact (tap-to-call testing): ${item.publicContactE164}.`,
      item.notes,
    ].join(' ');

    const extraProfile = (item.extraProfile ?? {}) as Record<string, unknown>;

    if (!listing) {
      listing = await listingRepo.save(
        listingRepo.create({
          partnerId: partner.id,
          categoryId: category.id,
          title: item.title,
          description,
          pricingModel: item.pricingModel,
          pricingLabel: item.pricingLabel,
          subcategory: item.subcategory ?? null,
          leadSlaMinutes: item.flowKind === 'directory_query' ? null : 30,
          travelRadiusKm: 15,
          offeredContactMethods: item.offeredContactMethods,
          isPublished: true,
          catalogVersion: 1,
          extraProfile,
        }),
      );
      result.listingsSeeded += 1;
    } else {
      // Keep published listings in sync with roster contact/flow metadata on re-seed.
      listing.title = item.title;
      listing.description = description;
      listing.pricingModel = item.pricingModel;
      listing.pricingLabel = item.pricingLabel;
      listing.subcategory = item.subcategory ?? null;
      listing.offeredContactMethods = item.offeredContactMethods;
      listing.extraProfile = extraProfile;
      listing.isPublished = true;
      await listingRepo.save(listing);
    }

    let enrollment = await enrollmentRepo.findOne({
      where: { partnerId: partner.id, categoryId: category.id },
    });
    if (!enrollment) {
      await enrollmentRepo.save(
        enrollmentRepo.create({
          partnerId: partner.id,
          categoryId: category.id,
          status: 'approved',
          enrolledAt: new Date('2026-01-01T00:00:00.000Z'),
          approvedAt: new Date('2026-01-01T00:00:00.000Z'),
        }),
      );
      result.enrollmentsSeeded += 1;
    } else if (enrollment.status !== 'approved') {
      enrollment.status = 'approved';
      enrollment.approvedAt = enrollment.approvedAt ?? new Date('2026-01-01T00:00:00.000Z');
      await enrollmentRepo.save(enrollment);
      result.enrollmentsSeeded += 1;
    }

    const existingArea = await dataSource.query(
      `SELECT id FROM service_areas WHERE listing_id = $1 LIMIT 1`,
      [listing.id],
    );
    if (!Array.isArray(existingArea) || existingArea.length === 0) {
      await dataSource.query(
        `INSERT INTO service_areas (listing_id, coverage_type, geom)
         VALUES ($1, 'polygon', ST_GeogFromText($2))`,
        [listing.id, item.polygonWkt],
      );
      result.areasSeeded += 1;
    } else {
      // Refresh coverage polygon on re-seed (e.g. Hyderabad → Sircilla).
      await dataSource.query(
        `UPDATE service_areas
         SET coverage_type = 'polygon', geom = ST_GeogFromText($2)
         WHERE listing_id = $1`,
        [listing.id, item.polygonWkt],
      );
    }
  }

  await seedHospitalBranches(dataSource, partnersByPhone);

  return result;
}

async function seedHospitalBranches(
  dataSource: DataSource,
  partnersByPhone: Map<string, Partner>,
): Promise<void> {
  const orgRepo = dataSource.getRepository(Organization);
  const branchRepo = dataSource.getRepository(OrganizationBranch);

  const hospitalSeeds = [
    {
      phone: '+919999900041',
      legalName: `${DEMO_NOT_REAL_PREFIX} Lotus Multispeciality Hospital`,
      profile: DEMO_HOSPITAL_LOTUS_PROFILE,
      /** Multiple branches under one org (Req 37.4). */
      branches: [
        {
          name: 'Sircilla Main',
          addressLine1: '[DEMO] NH road, Sircilla Main',
          totalBeds: 80,
        },
        {
          name: 'Chandurthi Road',
          addressLine1: '[DEMO] Chandurthi Road wing',
          totalBeds: 40,
        },
      ],
    },
    {
      phone: '+919999900042',
      legalName: `${DEMO_NOT_REAL_PREFIX} Greenfield Clinic & Hospital`,
      profile: DEMO_HOSPITAL_GREENFIELD_PROFILE,
      branches: [
        {
          name: 'Vemulawada Road',
          addressLine1: '[DEMO] Vemulawada Road clinic',
          totalBeds: 60,
        },
      ],
    },
  ] as const;

  for (const seed of hospitalSeeds) {
    const partner = partnersByPhone.get(seed.phone);
    if (!partner) continue;

    let org =
      partner.organizationId != null
        ? await orgRepo.findOne({ where: { id: partner.organizationId } })
        : null;
    if (!org) {
      org = await orgRepo.save(
        orgRepo.create({
          legalName: seed.legalName,
          orgType: 'hospital',
          status: 'approved',
        }),
      );
      partner.organizationId = org.id;
      partner.partnerType = 'organization';
      await dataSource.getRepository(Partner).save(partner);
    }

    for (const branchSeed of seed.branches) {
      const existing = await branchRepo.findOne({
        where: { organizationId: org.id, name: branchSeed.name },
      });
      if (!existing) {
        await branchRepo.save(
          branchRepo.create({
            organizationId: org.id,
            name: branchSeed.name,
            addressLine1: branchSeed.addressLine1,
            city: 'Sircilla',
            state: 'Telangana',
            pincode: '505301',
            contactE164: seed.profile.emergencySupportContactE164,
            totalBeds: branchSeed.totalBeds,
            isActive: true,
          }),
        );
      }
    }
  }
}

async function upsertUser(
  userRepo: Repository<User>,
  phoneE164: string,
  fullName: string,
  role: 'customer' | 'partner',
): Promise<boolean> {
  const existing = await userRepo.findOne({ where: { phoneE164 } });
  if (existing) {
    return false;
  }

  await userRepo.save(
    userRepo.create({
      phoneE164,
      fullName,
      role,
      status: 'active',
      locale: 'en',
      timezone: 'Asia/Kolkata',
    }),
  );
  return true;
}
