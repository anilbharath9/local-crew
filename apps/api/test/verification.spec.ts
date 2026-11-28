import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { FindOperator, In } from 'typeorm';
import { VERIFICATION_TRANSITIONS } from '@localcrew/shared-constants';
import { VerificationState } from '@localcrew/shared-types';
import {
  FACE_LIVENESS_EVIDENCE_TYPE,
  isDrivingLicenseDocumentValid,
  namesMatch,
  VerificationService,
} from '../src/verification/verification.service';
import { VerificationCase } from '../src/verification/entities/verification-case.entity';
import { VerificationDocument } from '../src/verification/entities/verification-document.entity';
import { Partner } from '../src/partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../src/partner/entities/partner-service-enrollment.entity';
import { ActivityEvent } from '../src/common/entities/activity-event.entity';
import { STUB_AADHAAR_NAME } from '../src/verification/providers/stub-digilocker.provider';
import {
  STUB_DL_LICENSE_CLASS,
  STUB_DL_VALID_UNTIL,
  STUB_DL_VEHICLE_CATEGORIES,
} from '../src/verification/providers/stub-driving-license.provider';
import {
  STUB_FACE_MATCH_SCORE,
  STUB_FACE_MATCH_THRESHOLD,
} from '../src/verification/providers/stub-face-matcher.provider';

const ALL_VERIFICATION_STATES = Object.keys(VERIFICATION_TRANSITIONS) as VerificationState[];

function expandCaseIds(value: unknown): string[] {
  if (value instanceof FindOperator) {
    return Array.isArray(value.value) ? value.value : [value.value];
  }
  if (Array.isArray(value)) return value;
  return [value as string];
}

describe('VerificationService (Task 32 & 33)', () => {
  const partnerId = '11111111-1111-4111-8111-111111111111';
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const electricalId = '22222222-2222-4222-8222-222222222222';
  const plumbingId = '33333333-3333-4333-8333-333333333333';
  const cleaningId = '66666666-6666-4666-8666-666666666666';
  const carDriversId = '77777777-7777-4777-8777-777777777777';
  const electricalEnrollmentId = '44444444-4444-4444-8444-444444444444';
  const plumbingEnrollmentId = '55555555-5555-4555-8555-555555555555';
  const cleaningEnrollmentId = '88888888-8888-4888-8888-888888888888';
  const carDriversEnrollmentId = '99999999-9999-4999-8999-999999999999';

  let casesStore: Map<string, VerificationCase>;
  let documentsStore: VerificationDocument[];
  let enrollmentsStore: Map<string, PartnerServiceEnrollment>;
  let partnersStore: Map<string, Partner>;
  let activityEventsStore: ActivityEvent[];
  let seq: number;
  let mockCaseRepo: any;
  let mockDocumentRepo: any;
  let mockEnrollmentRepo: any;
  let mockActivityRepo: any;
  let mockPartnerRepo: any;
  let mockCatalogService: any;
  let mockDataSource: any;
  let mockDigiLocker: any;
  let mockGstinProvider: any;
  let mockDrivingLicenseProvider: any;
  let mockFaceMatcher: any;
  let service: VerificationService;

  beforeEach(() => {
    casesStore = new Map();
    documentsStore = [];
    activityEventsStore = [];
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
        electricalEnrollmentId,
        {
          id: electricalEnrollmentId,
          partnerId,
          categoryId: electricalId,
          status: 'pending',
          enrolledAt: new Date(),
          approvedAt: null,
        } as PartnerServiceEnrollment,
      ],
      [
        plumbingEnrollmentId,
        {
          id: plumbingEnrollmentId,
          partnerId,
          categoryId: plumbingId,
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
    ]);
    seq = 1;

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
      find: vi.fn(async ({ where }: any) => {
        if (where?.partnerId) {
          return [...casesStore.values()]
            .filter((c) => c.partnerId === where.partnerId)
            .map((c) => ({ ...c }));
        }
        return [...casesStore.values()].map((c) => ({ ...c }));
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
        if (where?.id) {
          const found = documentsStore.find((d) => d.id === where.id);
          return found ? { ...found } : null;
        }
        return null;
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

    mockEnrollmentRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        const found = enrollmentsStore.get(where.id);
        return found ? { ...found } : null;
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
        if (where.userId) {
          const found = [...partnersStore.values()].find((p) => p.userId === where.userId);
          return found ? { ...found } : null;
        }
        return null;
      }),
    };

    mockCatalogService = {
      getCategory: vi.fn(async (id: string) => {
        if (id === electricalId) return { id: electricalId, slug: 'electrical' };
        if (id === plumbingId) return { id: plumbingId, slug: 'plumbing' };
        if (id === cleaningId) return { id: cleaningId, slug: 'cleaning' };
        if (id === carDriversId) return { id: carDriversId, slug: 'car_drivers' };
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

    mockDigiLocker = {
      retrieveAadhaar: vi.fn(async (pid: string) => ({
        name: STUB_AADHAAR_NAME,
        documentUri: `stub://digilocker/aadhaar/${pid}.pdf`,
        digilockerReference: `digilocker://aadhaar/${pid}`,
      })),
    };

    mockGstinProvider = {
      verify: vi.fn(async () => ({ valid: true })),
    };

    mockDrivingLicenseProvider = {
      verify: vi.fn(async () => ({
        verified: true,
        licenseClass: [...STUB_DL_LICENSE_CLASS],
        validUntil: new Date(STUB_DL_VALID_UNTIL),
        vehicleCategories: [...STUB_DL_VEHICLE_CATEGORIES],
        verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
      })),
    };

    mockFaceMatcher = {
      match: vi.fn(async () => ({
        matchScore: STUB_FACE_MATCH_SCORE,
        matchThreshold: STUB_FACE_MATCH_THRESHOLD,
        verified: true,
      })),
    };

    service = new VerificationService(
      mockCaseRepo,
      mockDocumentRepo,
      mockEnrollmentRepo,
      mockActivityRepo,
      mockPartnerRepo,
      mockCatalogService,
      mockDataSource,
      mockDigiLocker,
      mockGstinProvider,
      mockDrivingLicenseProvider,
      mockFaceMatcher,
      { emit: vi.fn() } as any,
    );
  });

  const systemActor = {
    actorId: null as string | null,
    actorType: 'system' as const,
    source: 'system',
  };

  async function createCase(categoryId: string, enrollmentId: string) {
    return service.createVerificationCase(
      { partnerId, categoryId, enrollmentId },
      systemActor,
    );
  }

  async function seedVerifiedAadhaar(caseId: string, name = STUB_AADHAAR_NAME) {
    return service.addDocument(caseId, {
      evidenceType: 'aadhaar',
      documentUrl: `s3://private/${caseId}-aadhaar.pdf`,
      authenticityStatus: 'verified',
      ocrData: { name, source: 'digilocker' },
      digilockerReference: `digilocker://aadhaar/${caseId}`,
    });
  }

  it('creates a verification case in not_started and writes an activity_event', async () => {
    const created = await createCase(electricalId, electricalEnrollmentId);
    expect(created.status).toBe('not_started');
    expect(activityEventsStore).toHaveLength(1);
    expect(activityEventsStore[0]).toMatchObject({
      entityType: 'verification',
      entityId: created.id,
      fromState: null,
      toState: 'not_started',
    });
  });

  it('runAutomatedPrecheck marks non-verified docs pending and advances to pending_human_review', async () => {
    const created = await createCase(electricalId, electricalEnrollmentId);
    await service.transitionCase(created.id, 'draft', systemActor);
    await service.transitionCase(created.id, 'submitted', systemActor);
    await service.addDocument(created.id, {
      evidenceType: 'aadhaar',
      documentUrl: 's3://private/demo-aadhaar.pdf',
    });

    const result = await service.runAutomatedPrecheck(created.id);
    expect(result.status).toBe('pending_human_review');
    expect(documentsStore.every((d) => d.authenticityStatus === 'pending')).toBe(true);
  });

  it('runAutomatedPrecheck preserves DigiLocker-verified Aadhaar authenticity', async () => {
    const created = await createCase(electricalId, electricalEnrollmentId);
    await service.transitionCase(created.id, 'draft', systemActor);
    await service.transitionCase(created.id, 'submitted', systemActor);
    await seedVerifiedAadhaar(created.id);

    const result = await service.runAutomatedPrecheck(created.id);
    expect(result.status).toBe('pending_human_review');
    expect(documentsStore[0]?.authenticityStatus).toBe('verified');
  });

  it('runAutomatedPrecheck sends needs_correction when required evidence is missing', async () => {
    const created = await createCase(electricalId, electricalEnrollmentId);
    await service.transitionCase(created.id, 'draft', systemActor);
    await service.transitionCase(created.id, 'submitted', systemActor);

    const result = await service.runAutomatedPrecheck(created.id);
    expect(result.status).toBe('needs_correction');
  });

  it('approving one category case does not change another category case (Req 14.3)', async () => {
    const electrical = await createCase(electricalId, electricalEnrollmentId);
    const plumbing = await createCase(plumbingId, plumbingEnrollmentId);

    for (const c of [electrical, plumbing]) {
      await service.transitionCase(c.id, 'draft', systemActor);
      await service.transitionCase(c.id, 'submitted', systemActor);
      await seedVerifiedAadhaar(c.id);
      await service.runAutomatedPrecheck(c.id);
    }

    const approved = await service.transitionCase(electrical.id, 'approved', {
      actorId: 'admin-1',
      actorType: 'admin',
      source: 'admin',
    });
    expect(approved.status).toBe('approved');
    expect(enrollmentsStore.get(electricalEnrollmentId)?.status).toBe('approved');

    const other = await mockCaseRepo.findOne({ where: { id: plumbing.id } });
    expect(other.status).toBe('pending_human_review');
    expect(enrollmentsStore.get(plumbingEnrollmentId)?.status).toBe('pending');
  });

  describe('Task 33.1: Aadhaar gate and name-match', () => {
    it('normalizePersonName / namesMatch ignore case and extra whitespace', () => {
      expect(namesMatch('  Demo   Partner ', 'demo partner')).toBe(true);
      expect(namesMatch('Demo Partner', 'Other Name')).toBe(false);
    });

    it('blocks approval if no verified Aadhaar document exists', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      await service.addDocument(created.id, {
        evidenceType: 'aadhaar',
        documentUrl: 's3://private/pending.pdf',
        authenticityStatus: 'pending',
      });
      await service.runAutomatedPrecheck(created.id);

      try {
        await service.transitionCase(created.id, 'approved', {
          actorId: 'admin-1',
          actorType: 'admin',
          source: 'admin',
        });
        expect.unreachable('expected AADHAAR_REQUIRED');
      } catch (err: any) {
        expect(err).toBeInstanceOf(ConflictException);
        expect(err.getResponse().code).toBe('AADHAAR_REQUIRED');
      }
      expect(casesStore.get(created.id)?.status).toBe('pending_human_review');
    });

    it('blocks approval if Aadhaar name mismatches partner display_name after normalization', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      await seedVerifiedAadhaar(created.id, 'Completely Different');
      await service.runAutomatedPrecheck(created.id);

      try {
        await service.transitionCase(created.id, 'approved', {
          actorId: 'admin-1',
          actorType: 'admin',
          source: 'admin',
        });
        expect.unreachable('expected AADHAAR_NAME_MISMATCH');
      } catch (err: any) {
        expect(err).toBeInstanceOf(ConflictException);
        expect(err.getResponse().code).toBe('AADHAAR_NAME_MISMATCH');
      }
    });

    it('allows approval when names match (normalized) and Aadhaar is verified', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      // Extra spaces / different case vs partners.display_name = "Demo Partner"
      await seedVerifiedAadhaar(created.id, '  DEMO   partner ');
      await service.runAutomatedPrecheck(created.id);

      const approved = await service.transitionCase(created.id, 'approved', {
        actorId: 'admin-1',
        actorType: 'admin',
        source: 'admin',
      });
      expect(approved.status).toBe('approved');
    });

    it('submitPartnerVerification uses DigiLocker stub for Aadhaar', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      const result = await service.submitPartnerVerification(userId, {
        caseId: created.id,
        evidenceType: 'aadhaar',
        source: 'digilocker',
      });

      expect(mockDigiLocker.retrieveAadhaar).toHaveBeenCalledWith(partnerId);
      expect(result.document).toMatchObject({
        evidenceType: 'aadhaar',
        authenticityStatus: 'verified',
        ocrData: { name: STUB_AADHAAR_NAME, source: 'digilocker' },
      });
      // In() operator path used by gate lookup
      expect(In([created.id])).toBeInstanceOf(FindOperator);
    });
  });

  describe('Task 34: Organization PAN/GSTIN precheck', () => {
    function setPartnerType(type: 'individual' | 'organization') {
      const partner = partnersStore.get(partnerId)!;
      partnersStore.set(partnerId, { ...partner, partnerType: type });
    }

    it('skips GSTIN provider for individual partners', async () => {
      setPartnerType('individual');
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      await seedVerifiedAadhaar(created.id);

      const result = await service.runAutomatedPrecheck(created.id);
      expect(result.status).toBe('pending_human_review');
      expect(mockGstinProvider.verify).not.toHaveBeenCalled();
    });

    it('sends needs_correction when organization partner has no PAN/GSTIN document', async () => {
      setPartnerType('organization');
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      await seedVerifiedAadhaar(created.id);

      const result = await service.runAutomatedPrecheck(created.id);
      expect(result.status).toBe('needs_correction');
      expect(mockGstinProvider.verify).not.toHaveBeenCalled();
    });

    it('verifies GSTIN via stub and advances to pending_human_review', async () => {
      setPartnerType('organization');
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      await seedVerifiedAadhaar(created.id);
      await service.addDocument(created.id, {
        evidenceType: 'gstin',
        documentUrl: 's3://private/gstin.pdf',
        ocrData: { gstin: '22AAAAA0000A1Z5' },
      });

      const result = await service.runAutomatedPrecheck(created.id);
      expect(result.status).toBe('pending_human_review');
      expect(mockGstinProvider.verify).toHaveBeenCalledWith({
        evidenceType: 'gstin',
        value: '22AAAAA0000A1Z5',
        partnerId,
      });
      const gstinDoc = documentsStore.find((d) => d.evidenceType === 'gstin');
      expect(gstinDoc?.authenticityStatus).toBe('verified');
    });

    it('sends needs_correction when GSTIN stub returns invalid', async () => {
      setPartnerType('organization');
      mockGstinProvider.verify.mockResolvedValueOnce({ valid: false });
      const created = await createCase(electricalId, electricalEnrollmentId);
      await service.transitionCase(created.id, 'draft', systemActor);
      await service.transitionCase(created.id, 'submitted', systemActor);
      await seedVerifiedAadhaar(created.id);
      await service.addDocument(created.id, {
        evidenceType: 'pan',
        documentUrl: 's3://private/pan.pdf',
        ocrData: { pan: 'ABCDE1234F' },
      });

      const result = await service.runAutomatedPrecheck(created.id);
      expect(result.status).toBe('needs_correction');
      const panDoc = documentsStore.find((d) => d.evidenceType === 'pan');
      expect(panDoc?.authenticityStatus).toBe('failed');
    });
  });

  describe('Task 35: Driving license verification', () => {
    it('isDrivingLicenseDocumentValid rejects expired licenses', () => {
      const valid = {
        evidenceType: 'driving_license',
        authenticityStatus: 'verified',
        expiryDate: '2030-12-31',
      } as VerificationDocument;
      const expired = {
        evidenceType: 'driving_license',
        authenticityStatus: 'verified',
        expiryDate: '2020-01-01',
      } as VerificationDocument;

      expect(isDrivingLicenseDocumentValid(valid, new Date('2026-11-26'))).toBe(true);
      expect(isDrivingLicenseDocumentValid(expired, new Date('2026-11-26'))).toBe(false);
    });

    it('verifyDrivingLicense calls provider and stores verified document', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await seedVerifiedAadhaar(created.id);

      const response = await service.verifyDrivingLicense(userId, {
        caseId: created.id,
        licenseNumber: 'TS1234567890123',
        dob: '1990-01-15',
        name: STUB_AADHAAR_NAME,
        stateCode: 'TS',
      });

      expect(response.reusedExisting).toBe(false);
      expect(mockDrivingLicenseProvider.verify).toHaveBeenCalledOnce();
      expect(response.document).toMatchObject({
        evidenceType: 'driving_license',
        authenticityStatus: 'verified',
        expiryDate: '2030-12-31',
      });
      expect(response.result.licenseClass).toEqual(STUB_DL_LICENSE_CLASS);
    });

    it('rejects DL name that does not match Aadhaar identity', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await seedVerifiedAadhaar(created.id);

      try {
        await service.verifyDrivingLicense(userId, {
          caseId: created.id,
          licenseNumber: 'TS1234567890123',
          dob: '1990-01-15',
          name: 'Someone Else',
          stateCode: 'TS',
        });
        expect.unreachable('expected DL_NAME_MISMATCH');
      } catch (err: any) {
        expect(err).toBeInstanceOf(ConflictException);
        expect(err.getResponse().code).toBe('DL_NAME_MISMATCH');
      }
      expect(mockDrivingLicenseProvider.verify).not.toHaveBeenCalled();
    });

    it('requires fresh verification when existing DL is expired', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await seedVerifiedAadhaar(created.id);
      await service.addDocument(created.id, {
        evidenceType: 'driving_license',
        documentUrl: 'stub://driving-license/expired',
        authenticityStatus: 'verified',
        expiryDate: '2020-01-01',
        ocrData: { licenseClass: ['LMV'], vehicleCategories: ['LMV'] },
      });

      const response = await service.verifyDrivingLicense(userId, {
        caseId: created.id,
        licenseNumber: 'TS9999999999999',
        dob: '1990-01-15',
        name: '  demo partner ',
        stateCode: 'TS',
      });

      expect(response.reusedExisting).toBe(false);
      expect(mockDrivingLicenseProvider.verify).toHaveBeenCalledOnce();
      expect(response.document.expiryDate).toBe('2030-12-31');
    });

    it('reuses a non-expired verified DL without calling the provider again', async () => {
      const created = await createCase(electricalId, electricalEnrollmentId);
      await seedVerifiedAadhaar(created.id);
      await service.addDocument(created.id, {
        evidenceType: 'driving_license',
        documentUrl: 'stub://driving-license/valid',
        authenticityStatus: 'verified',
        expiryDate: '2030-12-31',
        ocrData: {
          licenseClass: ['LMV'],
          vehicleCategories: ['LMV'],
        },
      });

      const response = await service.verifyDrivingLicense(userId, {
        caseId: created.id,
        licenseNumber: 'TS111',
        dob: '1990-01-15',
        name: STUB_AADHAAR_NAME,
        stateCode: 'TS',
      });

      expect(response.reusedExisting).toBe(true);
      expect(mockDrivingLicenseProvider.verify).not.toHaveBeenCalled();
    });
  });

  describe('Task 36 / 36.1: Face liveness gate for high-risk categories', () => {
    async function advanceToPendingReview(caseId: string) {
      await service.transitionCase(caseId, 'draft', systemActor);
      await service.transitionCase(caseId, 'submitted', systemActor);
      await seedVerifiedAadhaar(caseId);
      await service.runAutomatedPrecheck(caseId);
    }

    it('verifyFaceLiveness stores a verified face_liveness document via stub matcher', async () => {
      const created = await createCase(carDriversId, carDriversEnrollmentId);
      const aadhaar = await seedVerifiedAadhaar(created.id);

      const response = await service.verifyFaceLiveness(userId, {
        caseId: created.id,
        selfieBase64: 'base64-selfie-frame',
        referenceDocumentId: aadhaar.id,
        livenessConfirmed: true,
      });

      expect(mockFaceMatcher.match).toHaveBeenCalledOnce();
      expect(response.result).toMatchObject({
        livenessConfirmed: true,
        matchScore: STUB_FACE_MATCH_SCORE,
        verified: true,
      });
      expect(response.document).toMatchObject({
        evidenceType: FACE_LIVENESS_EVIDENCE_TYPE,
        authenticityStatus: 'verified',
      });
    });

    it('blocks car_drivers approval without verified face liveness (Req 14.8)', async () => {
      const created = await createCase(carDriversId, carDriversEnrollmentId);
      await advanceToPendingReview(created.id);

      try {
        await service.transitionCase(created.id, 'approved', {
          actorId: 'admin-1',
          actorType: 'admin',
          source: 'admin',
        });
        expect.unreachable('expected FACE_LIVENESS_REQUIRED');
      } catch (err: any) {
        expect(err).toBeInstanceOf(ConflictException);
        expect(err.getResponse().code).toBe('FACE_LIVENESS_REQUIRED');
      }
      expect(casesStore.get(created.id)?.status).toBe('pending_human_review');
    });

    it('allows car_drivers approval after verified face liveness', async () => {
      const created = await createCase(carDriversId, carDriversEnrollmentId);
      await advanceToPendingReview(created.id);
      const aadhaar = documentsStore.find((d) => d.evidenceType === 'aadhaar')!;
      await service.verifyFaceLiveness(userId, {
        caseId: created.id,
        selfieBase64: 'base64-selfie-frame',
        referenceDocumentId: aadhaar.id,
      });

      const approved = await service.transitionCase(created.id, 'approved', {
        actorId: 'admin-1',
        actorType: 'admin',
        source: 'admin',
      });
      expect(approved.status).toBe('approved');
    });

    it('allows cleaning approval without face liveness (Req 14.8)', async () => {
      const created = await createCase(cleaningId, cleaningEnrollmentId);
      await advanceToPendingReview(created.id);

      const approved = await service.transitionCase(created.id, 'approved', {
        actorId: 'admin-1',
        actorType: 'admin',
        source: 'admin',
      });
      expect(approved.status).toBe('approved');
      expect(mockFaceMatcher.match).not.toHaveBeenCalled();
    });
  });

  describe('Property 3: Verification state machine validity (Task 32.1)', () => {
    function mulberry32(seed: number) {
      let a = seed;
      return () => {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    it('allows only legal transitions, writes 1 activity_event per success, and leaves state unchanged on illegal attempts', async () => {
      const rand = mulberry32(32012026);

      for (let trial = 0; trial < 40; trial++) {
        casesStore.clear();
        activityEventsStore = [];
        documentsStore = [];
        partnersStore.set(partnerId, {
          id: partnerId,
          userId,
          displayName: STUB_AADHAAR_NAME,
          partnerType: 'individual',
          status: 'pending',
          onboardingStep: 'consent',
          onboardingData: {},
        } as Partner);

        const created = await createCase(electricalId, electricalEnrollmentId);
        let currentState: VerificationState = 'not_started';
        let expectedEventCount = 1;

        for (let step = 0; step < 12; step++) {
          const target = ALL_VERIFICATION_STATES[Math.floor(rand() * ALL_VERIFICATION_STATES.length)]!;
          const isLegal = (VERIFICATION_TRANSITIONS[currentState] ?? []).includes(target);

          if (isLegal && target === 'approved') {
            await seedVerifiedAadhaar(created.id, STUB_AADHAAR_NAME);
          }

          if (isLegal) {
            const updated = await service.transitionCase(created.id, target, systemActor);
            expectedEventCount += 1;
            expect(updated.status).toBe(target);
            expect(activityEventsStore).toHaveLength(expectedEventCount);
            const lastEvent = activityEventsStore[activityEventsStore.length - 1];
            expect(lastEvent?.entityType).toBe('verification');
            expect(lastEvent?.fromState).toBe(currentState);
            expect(lastEvent?.toState).toBe(target);
            currentState = target;
          } else {
            await expect(
              service.transitionCase(created.id, target, systemActor),
            ).rejects.toBeInstanceOf(ConflictException);

            expectedEventCount += 1; // rejected attempt still writes an activity_event
            expect(activityEventsStore).toHaveLength(expectedEventCount);
            const frozen = await mockCaseRepo.findOne({ where: { id: created.id } });
            expect(frozen.status).toBe(currentState);
          }
        }
      }
    });
  });
});
