import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { FindOperator } from 'typeorm';
import {
  FACE_LIVENESS_EVIDENCE_TYPE,
  VerificationService,
} from '../src/verification/verification.service';
import { VerificationCase } from '../src/verification/entities/verification-case.entity';
import { VerificationDocument } from '../src/verification/entities/verification-document.entity';
import { VerificationReview } from '../src/verification/entities/verification-review.entity';
import { Partner } from '../src/partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../src/partner/entities/partner-service-enrollment.entity';
import { ActivityEvent } from '../src/common/entities/activity-event.entity';
import { AdminAuditEvent } from '../src/admin/entities/admin-audit-event.entity';
import { AdminVerificationService } from '../src/admin/admin-verification.service';
import { STUB_AADHAAR_NAME } from '../src/verification/providers/stub-digilocker.provider';

function expandCaseIds(value: unknown): string[] {
  if (value instanceof FindOperator) {
    return Array.isArray(value.value) ? value.value : [value.value];
  }
  if (Array.isArray(value)) return value;
  return [value as string];
}

describe('Admin verification review console (Task 38 / 38.1)', () => {
  const partnerId = '11111111-1111-4111-8111-111111111111';
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const carDriversId = '77777777-7777-4777-8777-777777777777';
  const cleaningId = '66666666-6666-4666-8666-666666666666';
  const carDriversEnrollmentId = '99999999-9999-4999-8999-999999999999';
  const cleaningEnrollmentId = '88888888-8888-4888-8888-888888888888';
  const adminPrimaryId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const adminSecondaryId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  let casesStore: Map<string, VerificationCase>;
  let documentsStore: VerificationDocument[];
  let reviewsStore: VerificationReview[];
  let auditStore: AdminAuditEvent[];
  let enrollmentsStore: Map<string, PartnerServiceEnrollment>;
  let partnersStore: Map<string, Partner>;
  let activityEventsStore: ActivityEvent[];
  let seq: number;

  let mockCaseRepo: any;
  let mockDocumentRepo: any;
  let mockReviewRepo: any;
  let mockAuditRepo: any;
  let mockEnrollmentRepo: any;
  let mockActivityRepo: any;
  let mockPartnerRepo: any;
  let mockCatalogService: any;
  let mockDataSource: any;
  let verificationService: VerificationService;
  let adminService: AdminVerificationService;

  beforeEach(() => {
    casesStore = new Map();
    documentsStore = [];
    reviewsStore = [];
    auditStore = [];
    activityEventsStore = [];
    seq = 1;

    partnersStore = new Map([
      [
        partnerId,
        {
          id: partnerId,
          userId,
          displayName: STUB_AADHAAR_NAME,
          partnerType: 'individual',
          status: 'pending',
          onboardingStep: 'consent',
          onboardingData: {},
        } as Partner,
      ],
    ]);

    enrollmentsStore = new Map([
      [
        carDriversEnrollmentId,
        {
          id: carDriversEnrollmentId,
          partnerId,
          categoryId: carDriversId,
          status: 'pending',
          enrolledAt: new Date(),
          approvedAt: null,
        } as PartnerServiceEnrollment,
      ],
      [
        cleaningEnrollmentId,
        {
          id: cleaningEnrollmentId,
          partnerId,
          categoryId: cleaningId,
          status: 'pending',
          enrolledAt: new Date(),
          approvedAt: null,
        } as PartnerServiceEnrollment,
      ],
    ]);

    mockCaseRepo = {
      create: vi.fn((data: Partial<VerificationCase>) => ({ ...data }) as VerificationCase),
      save: vi.fn(async (entity: VerificationCase) => {
        if (!entity.id) entity.id = `case-${String(seq++).padStart(4, '0')}`;
        casesStore.set(entity.id, { ...entity });
        return { ...casesStore.get(entity.id)! };
      }),
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const found = casesStore.get(where.id);
          return found ? { ...found } : null;
        }
        return null;
      }),
      find: vi.fn(async ({ where }: any = {}) => {
        let rows = [...casesStore.values()];
        if (where?.status) rows = rows.filter((c) => c.status === where.status);
        if (where?.categoryId) rows = rows.filter((c) => c.categoryId === where.categoryId);
        if (where?.assignedReviewerId) {
          rows = rows.filter((c) => c.assignedReviewerId === where.assignedReviewerId);
        }
        if (where?.partnerId) rows = rows.filter((c) => c.partnerId === where.partnerId);
        return rows.map((c) => ({ ...c }));
      }),
    };

    mockDocumentRepo = {
      create: vi.fn((data: Partial<VerificationDocument>) => ({ ...data }) as VerificationDocument),
      save: vi.fn(async (entity: VerificationDocument) => {
        if (!entity.id) {
          entity.id = `doc-${String(seq++).padStart(4, '0')}`;
          documentsStore.push({ ...entity });
        } else {
          const idx = documentsStore.findIndex((d) => d.id === entity.id);
          if (idx >= 0) documentsStore[idx] = { ...entity };
          else documentsStore.push({ ...entity });
        }
        return { ...entity };
      }),
      findOne: vi.fn(async ({ where }: any) => {
        const found = documentsStore.find((d) => d.id === where.id);
        return found ? { ...found } : null;
      }),
      find: vi.fn(async ({ where }: any) => {
        if (where?.verificationCaseId && where.evidenceType) {
          const caseIds = expandCaseIds(where.verificationCaseId);
          return documentsStore
            .filter(
              (d) =>
                caseIds.includes(d.verificationCaseId) &&
                d.evidenceType === where.evidenceType &&
                (where.authenticityStatus == null ||
                  d.authenticityStatus === where.authenticityStatus),
            )
            .map((d) => ({ ...d }));
        }
        return documentsStore
          .filter((d) => d.verificationCaseId === where.verificationCaseId)
          .map((d) => ({ ...d }));
      }),
    };

    mockReviewRepo = {
      create: vi.fn((data: Partial<VerificationReview>) => ({ ...data }) as VerificationReview),
      save: vi.fn(async (entity: VerificationReview) => {
        if (!entity.id) entity.id = `review-${String(seq++).padStart(4, '0')}`;
        reviewsStore.push({ ...entity });
        return { ...entity };
      }),
    };

    mockAuditRepo = {
      create: vi.fn((data: Partial<AdminAuditEvent>) => ({ ...data }) as AdminAuditEvent),
      save: vi.fn(async (entity: AdminAuditEvent) => {
        if (!entity.id) entity.id = `audit-${String(seq++).padStart(4, '0')}`;
        auditStore.push({ ...entity });
        return { ...entity };
      }),
    };

    mockEnrollmentRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const found = enrollmentsStore.get(where.id);
          return found ? { ...found } : null;
        }
        if (where.partnerId && where.categoryId) {
          const found = [...enrollmentsStore.values()].find(
            (e) => e.partnerId === where.partnerId && e.categoryId === where.categoryId,
          );
          return found ? { ...found } : null;
        }
        return null;
      }),
      save: vi.fn(async (entity: PartnerServiceEnrollment) => {
        enrollmentsStore.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    mockActivityRepo = {
      create: vi.fn((data: Partial<ActivityEvent>) => ({ ...data }) as ActivityEvent),
      save: vi.fn(async (event: ActivityEvent) => {
        const saved = {
          id: `ae-${activityEventsStore.length + 1}`,
          createdAt: new Date(),
          ...event,
        } as ActivityEvent;
        activityEventsStore.push(saved);
        return saved;
      }),
    };

    mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const found = partnersStore.get(where.id);
          return found ? { ...found } : null;
        }
        return null;
      }),
    };

    mockCatalogService = {
      getCategory: vi.fn(async (id: string) => {
        if (id === carDriversId) return { id: carDriversId, slug: 'car_drivers' };
        if (id === cleaningId) return { id: cleaningId, slug: 'cleaning' };
        throw new Error(`Unknown category ${id}`);
      }),
      getCategoryPolicyVersion: vi.fn(async (categoryId: string) => ({
        categoryId,
        version: 1,
        verificationRequirements: {
          aadhaarRequired: true,
          faceLivenessRequired: categoryId === carDriversId,
        },
      })),
    };

    mockDataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: (entity: any) => {
            if (entity === VerificationCase) return mockCaseRepo;
            if (entity === ActivityEvent) return mockActivityRepo;
            if (entity === PartnerServiceEnrollment) return mockEnrollmentRepo;
            if (entity === VerificationDocument) return mockDocumentRepo;
            if (entity === Partner) return mockPartnerRepo;
            throw new Error(`Unexpected repository ${entity?.name}`);
          },
        };
        return cb(manager);
      }),
    };

    verificationService = new VerificationService(
      mockCaseRepo,
      mockDocumentRepo,
      mockEnrollmentRepo,
      mockActivityRepo,
      mockPartnerRepo,
      mockCatalogService,
      mockDataSource,
      { retrieveAadhaar: vi.fn() },
      { verify: vi.fn(async () => ({ valid: true })) },
      { verify: vi.fn() },
      {
        match: vi.fn(async () => ({
          matchScore: 95,
          matchThreshold: 80,
          verified: true,
        })),
      },
      { emit: vi.fn() } as any,
    );

    adminService = new AdminVerificationService(
      mockCaseRepo,
      mockReviewRepo,
      mockAuditRepo,
      mockEnrollmentRepo,
      verificationService,
      mockCatalogService,
    );
  });

  const systemActor = {
    actorId: null as string | null,
    actorType: 'system' as const,
    source: 'system',
  };

  async function seedCaseToPendingReview(categoryId: string, enrollmentId: string) {
    const created = await verificationService.createVerificationCase(
      { partnerId, categoryId, enrollmentId },
      systemActor,
    );
    await verificationService.transitionCase(created.id, 'draft', systemActor);
    await verificationService.transitionCase(created.id, 'submitted', systemActor);
    await verificationService.addDocument(created.id, {
      evidenceType: 'aadhaar',
      documentUrl: 's3://private/aadhaar.pdf',
      authenticityStatus: 'verified',
      ocrData: { name: STUB_AADHAAR_NAME, source: 'digilocker' },
    });
    if (categoryId === carDriversId) {
      await verificationService.addDocument(created.id, {
        evidenceType: FACE_LIVENESS_EVIDENCE_TYPE,
        documentUrl: 'stub://face-liveness',
        authenticityStatus: 'verified',
        ocrData: { verified: true, matchScore: 95 },
      });
    }
    await verificationService.runAutomatedPrecheck(created.id);
    return created.id;
  }

  it('lists verification cases with status/category/reviewer filters', async () => {
    const caseId = await seedCaseToPendingReview(carDriversId, carDriversEnrollmentId);
    await adminService.submitReview(
      caseId,
      { decision: 'approve', notes: 'primary ok' },
      { adminId: adminPrimaryId },
    );

    const byStatus = await adminService.listCases({ status: 'pending_human_review' });
    expect(byStatus.some((c) => c.id === caseId)).toBe(true);

    const byCategory = await adminService.listCases({ category_id: carDriversId });
    expect(byCategory).toHaveLength(1);

    const byReviewer = await adminService.listCases({
      assigned_reviewer_id: adminPrimaryId,
    });
    expect(byReviewer).toHaveLength(1);
  });

  it('requires secondary approval for car_drivers before approved (Req 24.3)', async () => {
    const caseId = await seedCaseToPendingReview(carDriversId, carDriversEnrollmentId);

    expect(await adminService.isListingPublishEligible(partnerId, carDriversId)).toBe(false);

    const primary = await adminService.submitReview(
      caseId,
      { decision: 'approve', notes: 'primary', checklist_results: { dl: true } },
      { adminId: adminPrimaryId },
    );
    expect(primary.awaitingSecondaryApproval).toBe(true);
    expect(primary.verificationCase.status).toBe('pending_human_review');
    expect(primary.verificationCase.assignedReviewerId).toBe(adminPrimaryId);
    expect(reviewsStore).toHaveLength(1);
    expect(auditStore).toHaveLength(1);
    expect(auditStore[0]?.action).toBe('verification_review_approve');

    try {
      await adminService.submitReview(
        caseId,
        { decision: 'approve' },
        { adminId: adminPrimaryId },
      );
      expect.unreachable('expected SECONDARY_APPROVER_REQUIRED');
    } catch (err: any) {
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getResponse().code).toBe('SECONDARY_APPROVER_REQUIRED');
    }

    const secondary = await adminService.submitReview(
      caseId,
      { decision: 'approve', notes: 'secondary ok' },
      { adminId: adminSecondaryId },
    );
    expect(secondary.awaitingSecondaryApproval).toBe(false);
    expect(secondary.verificationCase.status).toBe('approved');
    expect(secondary.verificationCase.secondaryReviewerId).toBe(adminSecondaryId);
    expect(enrollmentsStore.get(carDriversEnrollmentId)?.status).toBe('approved');
    expect(await adminService.isListingPublishEligible(partnerId, carDriversId)).toBe(true);
    expect(auditStore.some((a) => a.twoPersonApproved)).toBe(true);
  });

  it('allows cleaning approval with a single reviewer (no secondary)', async () => {
    const caseId = await seedCaseToPendingReview(cleaningId, cleaningEnrollmentId);

    const result = await adminService.submitReview(
      caseId,
      { decision: 'approve', notes: 'looks good' },
      { adminId: adminPrimaryId },
    );

    expect(result.awaitingSecondaryApproval).toBe(false);
    expect(result.verificationCase.status).toBe('approved');
    expect(result.verificationCase.secondaryReviewerId == null).toBe(true);
    expect(enrollmentsStore.get(cleaningEnrollmentId)?.status).toBe('approved');
    expect(await adminService.isListingPublishEligible(partnerId, cleaningId)).toBe(true);
  });
});
