import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OnboardingService } from '../src/partner/onboarding.service';
import { OnboardingController } from '../src/partner/onboarding.controller';
import { Partner } from '../src/partner/entities/partner.entity';
import { Organization } from '../src/partner/entities/organization.entity';
import { PartnerServiceEnrollment } from '../src/partner/entities/partner-service-enrollment.entity';
import { OrganizationMembership } from '../src/partner/entities/organization-membership.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { Reflector } from '@nestjs/core';

describe('Partner Onboarding (Task 30)', () => {
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const electricalId = '11111111-1111-4111-8111-111111111111';
  const plumbingId = '22222222-2222-4222-8222-222222222222';

  let partnersStore: Map<string, Partner>;
  let enrollmentsStore: PartnerServiceEnrollment[];
  let orgsStore: Map<string, Organization>;
  let membershipsStore: OrganizationMembership[];
  let seq: number;
  let mockPartnerRepo: any;
  let mockOrgRepo: any;
  let mockEnrollmentRepo: any;
  let mockMembershipRepo: any;
  let mockCatalogService: any;
  let mockDataSource: any;
  let service: OnboardingService;

  beforeEach(() => {
    partnersStore = new Map();
    enrollmentsStore = [];
    orgsStore = new Map();
    membershipsStore = [];
    seq = 1;

    mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.userId) {
          for (const p of partnersStore.values()) {
            if (p.userId === where.userId) return { ...p };
          }
        }
        if (where.id) return partnersStore.get(where.id) ? { ...partnersStore.get(where.id)! } : null;
        return null;
      }),
      create: vi.fn((data: Partial<Partner>) => ({ ...data }) as Partner),
      save: vi.fn(async (partner: Partner) => {
        if (!partner.id) partner.id = `partner-${seq++}`;
        partnersStore.set(partner.id, { ...partner, onboardingData: { ...(partner.onboardingData ?? {}) } });
        return { ...partnersStore.get(partner.id)! };
      }),
    };

    mockOrgRepo = {
      findOne: vi.fn(async ({ where }: any) => (where.id ? orgsStore.get(where.id) ?? null : null)),
      create: vi.fn((data: Partial<Organization>) => ({ ...data }) as Organization),
      save: vi.fn(async (org: Organization) => {
        if (!org.id) org.id = `org-${seq++}`;
        orgsStore.set(org.id, { ...org });
        return { ...org };
      }),
    };

    mockEnrollmentRepo = {
      find: vi.fn(async ({ where }: any) =>
        enrollmentsStore.filter((e) => e.partnerId === where.partnerId).map((e) => ({ ...e })),
      ),
      findOne: vi.fn(async ({ where }: any) => {
        const found = enrollmentsStore.find(
          (e) => e.partnerId === where.partnerId && e.categoryId === where.categoryId,
        );
        return found ? { ...found } : null;
      }),
      create: vi.fn((data: Partial<PartnerServiceEnrollment>) => ({ ...data }) as PartnerServiceEnrollment),
      save: vi.fn(async (row: PartnerServiceEnrollment) => {
        if (!row.id) row.id = `enroll-${seq++}`;
        enrollmentsStore.push({ ...row });
        return { ...row };
      }),
    };

    mockMembershipRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        const found = membershipsStore.find(
          (m) => m.organizationId === where.organizationId && m.partnerId === where.partnerId,
        );
        return found ? { ...found } : null;
      }),
      create: vi.fn((data: Partial<OrganizationMembership>) => ({ ...data }) as OrganizationMembership),
      save: vi.fn(async (row: OrganizationMembership) => {
        if (!row.id) row.id = `mem-${seq++}`;
        membershipsStore.push({ ...row });
        return { ...row };
      }),
    };

    mockCatalogService = {
      getCategory: vi.fn(async (idOrSlug: string) => {
        if (idOrSlug === 'electrical' || idOrSlug === electricalId) {
          return { id: electricalId, slug: 'electrical' };
        }
        if (idOrSlug === 'plumbing' || idOrSlug === plumbingId) {
          return { id: plumbingId, slug: 'plumbing' };
        }
        throw new Error(`Unknown category ${idOrSlug}`);
      }),
    };

    mockDataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: (entity: any) => {
            if (entity === Organization) return mockOrgRepo;
            if (entity === OrganizationMembership) return mockMembershipRepo;
            if (entity === Partner) return mockPartnerRepo;
            throw new Error(`Unexpected entity ${entity?.name}`);
          },
        };
        return cb(manager);
      }),
    };

    service = new OnboardingService(
      mockPartnerRepo,
      mockEnrollmentRepo,
      mockCatalogService,
      mockDataSource,
    );
  });

  it('guides a partner through all onboarding steps and submits as pending', async () => {
    const started = await service.upsertOnboarding(userId, {
      step: 'phone_verification',
      displayName: '[DEMO] — NOT REAL Spark',
    });
    expect(started.partner.onboardingStep).toBe('phone_verification');
    expect(started.partner.status).toBe('pending');

    await service.upsertOnboarding(userId, {
      step: 'individual_or_org',
      partnerType: 'individual',
      displayName: '[DEMO] — NOT REAL Spark',
    });
    await service.upsertOnboarding(userId, {
      step: 'category_selection',
      categoryIds: ['electrical'],
    });
    await service.upsertOnboarding(userId, {
      step: 'address_and_coverage',
      address: {
        line1: 'Road 1',
        city: 'Sircilla',
        state: 'Telangana',
        pincode: '500034',
      },
      coverage: { type: 'radius', radiusKm: 10 },
    });
    await service.upsertOnboarding(userId, {
      step: 'evidence_upload',
      evidence: [{ type: 'aadhaar_stub', uploadRef: 'upload://demo-1' }],
    });
    const done = await service.upsertOnboarding(userId, {
      step: 'consent',
      consentAccepted: true,
    });

    expect(done.partner.onboardingStep).toBe('consent');
    expect(done.partner.status).toBe('pending');
    expect(done.partner.consentAcceptedAt).toBeInstanceOf(Date);
    expect(done.enrollments).toHaveLength(1);
    expect(done.enrollments[0]?.status).toBe('pending');
  });

  it('rejects skipped steps and missing required fields', async () => {
    await service.upsertOnboarding(userId, { step: 'phone_verification' });

    await expect(
      service.upsertOnboarding(userId, {
        step: 'category_selection',
        categoryIds: ['electrical'],
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      service.upsertOnboarding(userId, {
        step: 'individual_or_org',
        partnerType: 'individual',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows a second pending category enrollment when partner already approved for another', async () => {
    await service.upsertOnboarding(userId, { step: 'phone_verification' });
    await service.upsertOnboarding(userId, {
      step: 'individual_or_org',
      partnerType: 'individual',
      displayName: '[DEMO] — NOT REAL Multi',
    });
    await service.upsertOnboarding(userId, {
      step: 'category_selection',
      categoryIds: ['electrical'],
    });
    await service.upsertOnboarding(userId, {
      step: 'address_and_coverage',
      address: {
        line1: 'Road 1',
        city: 'Sircilla',
        state: 'Telangana',
        pincode: '500034',
      },
      coverage: { type: 'pincode', pincodes: ['500034'] },
    });
    await service.upsertOnboarding(userId, {
      step: 'evidence_upload',
      evidence: [{ type: 'aadhaar_stub', uploadRef: 'upload://demo-1' }],
    });
    await service.upsertOnboarding(userId, {
      step: 'consent',
      consentAccepted: true,
    });

    // Simulate admin approval for electrical only
    const electricalEnrollment = enrollmentsStore.find((e) => e.categoryId === electricalId)!;
    electricalEnrollment.status = 'approved';
    electricalEnrollment.approvedAt = new Date();
    const partner = [...partnersStore.values()][0]!;
    partner.status = 'approved';

    const multi = await service.upsertOnboarding(userId, {
      step: 'category_selection',
      categoryIds: ['plumbing'],
    });

    expect(multi.enrollments).toHaveLength(2);
    const byCategory = Object.fromEntries(multi.enrollments.map((e) => [e.categoryId, e.status]));
    expect(byCategory[electricalId]).toBe('approved');
    expect(byCategory[plumbingId]).toBe('pending');
  });

  it('exposes POST /v1/partner/onboarding for partner role only', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OnboardingController],
      providers: [
        { provide: OnboardingService, useValue: service },
        Reflector,
        RolesGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = {
            userId,
            role: 'partner',
            phone: '+919999900011',
            sessionId: 'sess-1',
            mfaVerified: false,
          };
          return true;
        },
      })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    const res = await request(app.getHttpServer())
      .post('/v1/partner/onboarding')
      .send({ step: 'phone_verification', displayName: '[DEMO] — NOT REAL Spark' })
      .expect(201);

    expect(res.body.partner.onboardingStep).toBe('phone_verification');
    await app.close();
  });
});
