import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { VERIFICATION_TRANSITIONS } from '@localcrew/shared-constants';
import { VerificationState } from '@localcrew/shared-types';
import { CatalogService } from '../catalog/catalog.service';
import {
  ActivityActorType,
  ActivityEvent,
} from '../common/entities/activity-event.entity';
import { Partner } from '../partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';
import {
  VERIFICATION_STATUS_CHANGED_EVENT,
  VerificationStatusChangedEventPayload,
} from '../realtime/domain-events';
import {
  AuthenticityStatus,
  VerificationDocument,
  VerificationEvidenceType,
} from './entities/verification-document.entity';
import { VerificationCase } from './entities/verification-case.entity';
import {
  DIGILOCKER_PROVIDER,
  DigiLockerProvider,
} from './providers/digilocker.provider.interface';
import {
  GSTIN_VERIFICATION_PROVIDER,
  GstinVerificationProvider,
} from './providers/gstin.provider.interface';
import {
  DRIVING_LICENSE_PROVIDER,
  DrivingLicenseInput,
  DrivingLicenseProvider,
  DrivingLicenseVerificationResult,
} from './providers/driving-license.provider.interface';
import {
  FACE_MATCHER_PROVIDER,
  FaceMatcherProvider,
} from './providers/face-matcher.provider.interface';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { VerifyDrivingLicenseDto } from './dto/verify-driving-license.dto';
import { VerifyFaceLivenessDto } from './dto/verify-face-liveness.dto';

/** High-risk categories that require face liveness before approval (Req 14.8). */
export const HIGH_RISK_FACE_LIVENESS_SLUGS = new Set(['car_drivers', 'ambulance']);

export const FACE_LIVENESS_EVIDENCE_TYPE = 'face_liveness';

export interface FaceLivenessResult {
  livenessConfirmed: boolean;
  matchScore: number;
  matchThreshold: number;
  verified: boolean;
}

export interface VerificationTransitionActor {
  actorId: string | null;
  actorType: ActivityActorType;
  source: string;
  reason?: string;
  idempotencyKey?: string;
}

export interface CreateVerificationCaseInput {
  partnerId: string;
  categoryId: string;
  enrollmentId: string;
  jurisdiction?: string;
  reviewMethodology?: Record<string, unknown>;
}

export interface AddVerificationDocumentInput {
  evidenceType: VerificationEvidenceType | string;
  documentUrl: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  digilockerReference?: string;
  authenticityStatus?: AuthenticityStatus;
  ocrData?: Record<string, unknown>;
}

function requiredEvidenceTypes(requirements: Record<string, unknown>): string[] {
  const required: string[] = [];
  if (requirements.aadhaarRequired === true) {
    required.push('aadhaar');
  }
  if (requirements.drivingLicenseRequired === true) {
    required.push('driving_license');
  }
  return required;
}

/** Case-insensitive, whitespace-normalized name comparison (Req 14.6). */
export function normalizePersonName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function namesMatch(a: string, b: string): boolean {
  return normalizePersonName(a) === normalizePersonName(b);
}

function aadhaarNameFromDocument(doc: VerificationDocument): string | null {
  const name = doc.ocrData?.name;
  return typeof name === 'string' && name.trim().length > 0 ? name : null;
}

function businessIdFromDocument(
  doc: VerificationDocument,
  evidenceType: 'pan' | 'gstin',
): string | null {
  const data = doc.ocrData ?? {};
  const keyed = data[evidenceType];
  if (typeof keyed === 'string' && keyed.trim().length > 0) {
    return keyed.trim();
  }
  const number = data.number;
  if (typeof number === 'string' && number.trim().length > 0) {
    return number.trim();
  }
  return null;
}

function toDateOnly(value: Date | string): string {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

/** Req 35.4: expired driving licenses are not treated as valid verification. */
export function isDrivingLicenseDocumentValid(
  doc: VerificationDocument,
  now: Date = new Date(),
): boolean {
  if (doc.evidenceType !== 'driving_license') {
    return false;
  }
  if (doc.authenticityStatus !== 'verified') {
    return false;
  }
  if (!doc.expiryDate) {
    return false;
  }
  return toDateOnly(doc.expiryDate) >= toDateOnly(now);
}

@Injectable()
export class VerificationService {
  constructor(
    @InjectRepository(VerificationCase)
    private readonly caseRepository: Repository<VerificationCase>,
    @InjectRepository(VerificationDocument)
    private readonly documentRepository: Repository<VerificationDocument>,
    @InjectRepository(PartnerServiceEnrollment)
    private readonly enrollmentRepository: Repository<PartnerServiceEnrollment>,
    @InjectRepository(ActivityEvent)
    private readonly activityEventRepository: Repository<ActivityEvent>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    private readonly catalogService: CatalogService,
    private readonly dataSource: DataSource,
    @Inject(DIGILOCKER_PROVIDER)
    private readonly digiLockerProvider: DigiLockerProvider,
    @Inject(GSTIN_VERIFICATION_PROVIDER)
    private readonly gstinVerificationProvider: GstinVerificationProvider,
    @Inject(DRIVING_LICENSE_PROVIDER)
    private readonly drivingLicenseProvider: DrivingLicenseProvider,
    @Inject(FACE_MATCHER_PROVIDER)
    private readonly faceMatcherProvider: FaceMatcherProvider,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Create a per-category verification case in `not_started` and record an activity_event.
   * Cases for different categories are independent (Req 14.3).
   */
  async createVerificationCase(
    input: CreateVerificationCaseInput,
    actor: VerificationTransitionActor,
  ): Promise<VerificationCase> {
    const enrollment = await this.enrollmentRepository.findOne({
      where: { id: input.enrollmentId },
    });
    if (!enrollment) {
      throw new NotFoundException({
        code: 'ENROLLMENT_NOT_FOUND',
        message: `Enrollment '${input.enrollmentId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (enrollment.partnerId !== input.partnerId || enrollment.categoryId !== input.categoryId) {
      throw new ConflictException({
        code: 'ENROLLMENT_MISMATCH',
        message: 'Enrollment does not match partnerId/categoryId',
        correlationId: crypto.randomUUID(),
      });
    }

    // Ensure category exists
    await this.catalogService.getCategory(input.categoryId);

    const correlationId = crypto.randomUUID();
    return this.dataSource.transaction(async (manager) => {
      const caseRepo = manager.getRepository(VerificationCase);
      const eventRepo = manager.getRepository(ActivityEvent);

      const created = await caseRepo.save(
        caseRepo.create({
          partnerId: input.partnerId,
          categoryId: input.categoryId,
          enrollmentId: input.enrollmentId,
          status: 'not_started',
          jurisdiction: input.jurisdiction ?? null,
          reviewMethodology: input.reviewMethodology ?? null,
        }),
      );

      await eventRepo.save(
        eventRepo.create({
          entityType: 'verification',
          entityId: created.id,
          actorId: actor.actorId,
          actorType: actor.actorType,
          fromState: null,
          toState: 'not_started',
          reason: actor.reason ?? null,
          source: actor.source,
          idempotencyKey: actor.idempotencyKey ?? null,
          correlationId,
          metadata: {
            partnerId: created.partnerId,
            categoryId: created.categoryId,
            enrollmentId: created.enrollmentId,
          },
        }),
      );

      return created;
    });
  }

  /**
   * Enforce VERIFICATION_TRANSITIONS and write an activity_event in the same DB transaction.
   * Approval is gated by mandatory verified Aadhaar + name match (Req 14.6).
   */
  async transitionCase(
    caseId: string,
    toState: VerificationState,
    actor: VerificationTransitionActor,
  ): Promise<VerificationCase> {
    const verificationCase = await this.caseRepository.findOne({ where: { id: caseId } });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const fromState = verificationCase.status;
    const allowedTargets = VERIFICATION_TRANSITIONS[fromState] ?? [];

    if (!allowedTargets.includes(toState)) {
      const correlationId = crypto.randomUUID();
      await this.activityEventRepository.save(
        this.activityEventRepository.create({
          entityType: 'verification',
          entityId: verificationCase.id,
          actorId: actor.actorId,
          actorType: actor.actorType,
          fromState,
          toState: fromState,
          reason: actor.reason ?? null,
          source: actor.source,
          idempotencyKey: actor.idempotencyKey ?? null,
          correlationId,
          metadata: {
            type: 'transition_rejected',
            attemptedToState: toState,
          },
        }),
      );

      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Illegal verification transition from '${fromState}' to '${toState}'`,
        correlationId,
      });
    }

    if (toState === 'approved') {
      await this.assertAadhaarGate(verificationCase.partnerId);
      await this.assertFaceLivenessGate(
        verificationCase.partnerId,
        verificationCase.categoryId,
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const caseRepo = manager.getRepository(VerificationCase);
      const eventRepo = manager.getRepository(ActivityEvent);
      const enrollmentRepo = manager.getRepository(PartnerServiceEnrollment);

      verificationCase.status = toState;
      if (toState === 'submitted' && !verificationCase.submittedAt) {
        verificationCase.submittedAt = new Date();
      }
      if (toState === 'approved' && !verificationCase.approvedAt) {
        verificationCase.approvedAt = new Date();
      }

      const updated = await caseRepo.save(verificationCase);

      // Per-category independence: only this enrollment is updated on approval/rejection.
      if (toState === 'approved' || toState === 'rejected' || toState === 'needs_correction') {
        const enrollment = await enrollmentRepo.findOne({
          where: { id: updated.enrollmentId },
        });
        if (enrollment) {
          if (toState === 'approved') {
            enrollment.status = 'approved';
            enrollment.approvedAt = enrollment.approvedAt ?? new Date();
          } else if (toState === 'rejected') {
            enrollment.status = 'rejected';
          } else if (toState === 'needs_correction') {
            enrollment.status = 'needs_changes';
          }
          await enrollmentRepo.save(enrollment);
        }
      }

      await eventRepo.save(
        eventRepo.create({
          entityType: 'verification',
          entityId: updated.id,
          actorId: actor.actorId,
          actorType: actor.actorType,
          fromState,
          toState,
          reason: actor.reason ?? null,
          source: actor.source,
          idempotencyKey: actor.idempotencyKey ?? null,
          correlationId: crypto.randomUUID(),
          metadata: {
            partnerId: updated.partnerId,
            categoryId: updated.categoryId,
          },
        }),
      );

      return updated;
    });

    const partner = await this.partnerRepository.findOne({
      where: { id: saved.partnerId },
    });
    if (partner) {
      const payload: VerificationStatusChangedEventPayload = {
        caseId: saved.id,
        partnerId: saved.partnerId,
        partnerUserId: partner.userId,
        categoryId: saved.categoryId,
        fromState,
        toState,
        correlationId: crypto.randomUUID(),
      };
      this.eventEmitter.emit(VERIFICATION_STATUS_CHANGED_EVENT, payload);
    }

    return saved;
  }

  /**
   * Attach a document to a verification case.
   */
  async addDocument(
    caseId: string,
    input: AddVerificationDocumentInput,
  ): Promise<VerificationDocument> {
    const verificationCase = await this.caseRepository.findOne({ where: { id: caseId } });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    return this.documentRepository.save(
      this.documentRepository.create({
        verificationCaseId: caseId,
        evidenceType: input.evidenceType,
        documentUrl: input.documentUrl,
        issuer: input.issuer ?? null,
        issueDate: input.issueDate ?? null,
        expiryDate: input.expiryDate ?? null,
        digilockerReference: input.digilockerReference ?? null,
        authenticityStatus: input.authenticityStatus ?? 'pending',
        ocrData: input.ocrData ?? null,
      }),
    );
  }

  /**
   * Partner document submission via POST /v1/partner/verification (Req 14.6).
   * Aadhaar via DigiLocker (stub) or OCR fallback; other evidence types use documentUrl.
   */
  async submitPartnerVerification(
    userId: string,
    dto: SubmitVerificationDto,
  ): Promise<{ case: VerificationCase; document: VerificationDocument }> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    const verificationCase = await this.caseRepository.findOne({
      where: { id: dto.caseId },
    });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${dto.caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (verificationCase.partnerId !== partner.id) {
      throw new ConflictException({
        code: 'CASE_PARTNER_MISMATCH',
        message: 'Verification case does not belong to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const source = dto.source ?? (dto.evidenceType === 'aadhaar' ? 'digilocker' : 'ocr');

    if (dto.evidenceType === 'aadhaar' && source === 'digilocker') {
      const aadhaar = await this.digiLockerProvider.retrieveAadhaar(partner.id);
      const document = await this.addDocument(dto.caseId, {
        evidenceType: 'aadhaar',
        documentUrl: aadhaar.documentUri,
        digilockerReference: aadhaar.digilockerReference,
        authenticityStatus: 'verified',
        ocrData: { name: aadhaar.name, source: 'digilocker' },
        issuer: 'UIDAI',
      });
      return { case: verificationCase, document };
    }

    if (!dto.documentUrl?.trim()) {
      throw new BadRequestException({
        code: 'DOCUMENT_URL_REQUIRED',
        message: 'documentUrl is required for OCR / non-DigiLocker submissions',
        correlationId: crypto.randomUUID(),
      });
    }

    const isAadhaarOcr = dto.evidenceType === 'aadhaar' && source === 'ocr';
    const document = await this.addDocument(dto.caseId, {
      evidenceType: dto.evidenceType,
      documentUrl: dto.documentUrl.trim(),
      authenticityStatus: isAadhaarOcr && dto.ocrName?.trim() ? 'verified' : 'pending',
      ocrData: dto.ocrName?.trim()
        ? { name: dto.ocrName.trim(), source: isAadhaarOcr ? 'ocr' : 'upload' }
        : undefined,
    });

    return { case: verificationCase, document };
  }

  /**
   * Run automated precheck for a submitted case:
   * - ensure required document types exist for the category policy
   * - set authenticity_status = pending on each document (preserve verified Aadhaar)
   * - for organization partners, verify PAN/GSTIN via GstinVerificationProvider (Req 14.7)
   * - transition to pending_human_review when checks pass, else needs_correction
   */
  async runAutomatedPrecheck(
    caseId: string,
    actor: VerificationTransitionActor = {
      actorId: null,
      actorType: 'system',
      source: 'system',
    },
  ): Promise<VerificationCase> {
    let verificationCase = await this.caseRepository.findOne({ where: { id: caseId } });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (verificationCase.status === 'submitted') {
      verificationCase = await this.transitionCase(caseId, 'automated_precheck', {
        ...actor,
        reason: actor.reason ?? 'Entering automated precheck',
      });
    }

    if (verificationCase.status !== 'automated_precheck') {
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `runAutomatedPrecheck requires status 'automated_precheck' (got '${verificationCase.status}')`,
        correlationId: crypto.randomUUID(),
      });
    }

    const partner = await this.partnerRepository.findOne({
      where: { id: verificationCase.partnerId },
    });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: `Partner '${verificationCase.partnerId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const policy = await this.catalogService.getCategoryPolicyVersion(verificationCase.categoryId);
    const requiredTypes = requiredEvidenceTypes(policy.verificationRequirements ?? {});
    const documents = await this.documentRepository.find({
      where: { verificationCaseId: caseId },
    });

    for (const document of documents) {
      // Preserve verified Aadhaar / face liveness; mark other docs pending for human review.
      const preserveVerified =
        document.authenticityStatus === 'verified' &&
        (document.evidenceType === 'aadhaar' ||
          document.evidenceType === FACE_LIVENESS_EVIDENCE_TYPE ||
          document.evidenceType === 'pan' ||
          document.evidenceType === 'gstin' ||
          document.evidenceType === 'driving_license');
      if (!preserveVerified) {
        document.authenticityStatus = 'pending';
        await this.documentRepository.save(document);
      }
    }

    const presentTypes = new Set(documents.map((d) => d.evidenceType));
    const missing = requiredTypes.filter((type) => !presentTypes.has(type));

    if (missing.length > 0) {
      return this.transitionCase(caseId, 'needs_correction', {
        ...actor,
        reason: `Missing required evidence types: ${missing.join(', ')}`,
      });
    }

    if (partner.partnerType === 'organization') {
      const orgCheck = await this.runOrganizationBusinessIdPrecheck(
        partner.id,
        documents,
        actor,
        caseId,
      );
      if (orgCheck) {
        return orgCheck;
      }
    }

    return this.transitionCase(caseId, 'pending_human_review', {
      ...actor,
      reason: 'Automated precheck passed; awaiting human review',
    });
  }

  /**
   * Organization partners must submit PAN and/or GSTIN; each is verified via the stub/provider (Req 14.7).
   * Returns a needs_correction case when validation fails; otherwise null (continue precheck).
   */
  private async runOrganizationBusinessIdPrecheck(
    partnerId: string,
    documents: VerificationDocument[],
    actor: VerificationTransitionActor,
    caseId: string,
  ): Promise<VerificationCase | null> {
    const businessDocs = documents.filter(
      (d) => d.evidenceType === 'pan' || d.evidenceType === 'gstin',
    );

    if (businessDocs.length === 0) {
      return this.transitionCase(caseId, 'needs_correction', {
        ...actor,
        reason: 'Organization partners require a PAN or GSTIN document',
      });
    }

    for (const document of businessDocs) {
      const evidenceType = document.evidenceType as 'pan' | 'gstin';
      const value = businessIdFromDocument(document, evidenceType);
      if (!value) {
        return this.transitionCase(caseId, 'needs_correction', {
          ...actor,
          reason: `Organization ${evidenceType.toUpperCase()} document is missing an identifier`,
        });
      }

      const result = await this.gstinVerificationProvider.verify({
        evidenceType,
        value,
        partnerId,
      });

      if (!result.valid) {
        document.authenticityStatus = 'failed';
        await this.documentRepository.save(document);
        return this.transitionCase(caseId, 'needs_correction', {
          ...actor,
          reason: `Organization ${evidenceType.toUpperCase()} verification failed`,
        });
      }

      document.authenticityStatus = 'verified';
      document.ocrData = {
        ...(document.ocrData ?? {}),
        [evidenceType]: value,
        verifiedBy: 'gstin_provider',
      };
      await this.documentRepository.save(document);
    }

    return null;
  }

  /**
   * Mandatory Aadhaar gate before `approved` (Req 14.6 / Property 6):
   * - verified aadhaar document must exist for the partner
   * - Aadhaar name must match partners.display_name (normalized)
   */
  async assertAadhaarGate(partnerId: string): Promise<void> {
    const partner = await this.partnerRepository.findOne({ where: { id: partnerId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: `Partner '${partnerId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const verifiedAadhaar = await this.findVerifiedAadhaarForPartner(partnerId);
    if (!verifiedAadhaar) {
      throw new ConflictException({
        code: 'AADHAAR_REQUIRED',
        message:
          'Cannot approve verification without a verified Aadhaar document for this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const aadhaarName = aadhaarNameFromDocument(verifiedAadhaar);
    if (!aadhaarName || !namesMatch(aadhaarName, partner.displayName)) {
      throw new ConflictException({
        code: 'AADHAAR_NAME_MISMATCH',
        message:
          'Aadhaar-verified name does not match partner display name after normalization',
        correlationId: crypto.randomUUID(),
      });
    }
  }

  async findVerifiedAadhaarForPartner(
    partnerId: string,
  ): Promise<VerificationDocument | null> {
    const cases = await this.caseRepository.find({ where: { partnerId } });
    if (cases.length === 0) {
      return null;
    }

    const documents = await this.documentRepository.find({
      where: {
        verificationCaseId: In(cases.map((c) => c.id)),
        evidenceType: 'aadhaar',
        authenticityStatus: 'verified',
      },
    });

    return documents[0] ?? null;
  }

  /**
   * Verify driving license via provider and store in verification_documents (Req 35.3, 35.4).
   * Expired existing documents are not treated as valid — fresh verification is required.
   */
  async verifyDrivingLicense(
    userId: string,
    dto: VerifyDrivingLicenseDto,
  ): Promise<{
    result: DrivingLicenseVerificationResult;
    document: VerificationDocument;
    reusedExisting: boolean;
  }> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    const verificationCase = await this.caseRepository.findOne({
      where: { id: dto.caseId },
    });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${dto.caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (verificationCase.partnerId !== partner.id) {
      throw new ConflictException({
        code: 'CASE_PARTNER_MISMATCH',
        message: 'Verification case does not belong to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const existingValid = await this.findValidDrivingLicenseForPartner(partner.id);
    if (existingValid) {
      const ocr = existingValid.ocrData ?? {};
      return {
        reusedExisting: true,
        document: existingValid,
        result: {
          verified: true,
          licenseClass: Array.isArray(ocr.licenseClass)
            ? (ocr.licenseClass as string[])
            : [],
          validUntil: new Date(`${existingValid.expiryDate}T00:00:00.000Z`),
          vehicleCategories: Array.isArray(ocr.vehicleCategories)
            ? (ocr.vehicleCategories as string[])
            : [],
          verifiedAt: existingValid.uploadedAt ?? new Date(),
        },
      };
    }

    const aadhaar = await this.findVerifiedAadhaarForPartner(partner.id);
    const aadhaarName = aadhaar ? aadhaarNameFromDocument(aadhaar) : null;
    const identityName = aadhaarName ?? partner.displayName;
    if (!namesMatch(dto.name, identityName)) {
      throw new ConflictException({
        code: 'DL_NAME_MISMATCH',
        message:
          'Driving license holder name does not match Aadhaar-verified / partner identity',
        correlationId: crypto.randomUUID(),
      });
    }

    const input: DrivingLicenseInput = {
      licenseNumber: dto.licenseNumber.trim(),
      dob: dto.dob,
      name: dto.name.trim(),
      stateCode: dto.stateCode.trim().toUpperCase(),
    };

    const result = await this.drivingLicenseProvider.verify(input);
    if (!result.verified) {
      throw new ConflictException({
        code: 'DL_VERIFICATION_FAILED',
        message: 'Driving license verification failed',
        correlationId: crypto.randomUUID(),
      });
    }

    const expiryDate = toDateOnly(result.validUntil);
    const document = await this.addDocument(dto.caseId, {
      evidenceType: 'driving_license',
      documentUrl: `stub://driving-license/${input.licenseNumber}`,
      issuer: input.stateCode,
      expiryDate,
      authenticityStatus: 'verified',
      ocrData: {
        licenseNumber: input.licenseNumber,
        dob: input.dob,
        name: input.name,
        stateCode: input.stateCode,
        licenseClass: result.licenseClass,
        vehicleCategories: result.vehicleCategories,
        verifiedAt: result.verifiedAt.toISOString(),
        source: 'driving_license_provider',
      },
    });

    return { result, document, reusedExisting: false };
  }

  /**
   * Returns a non-expired verified driving license document for the partner, if any (Req 35.4).
   */
  async findValidDrivingLicenseForPartner(
    partnerId: string,
    now: Date = new Date(),
  ): Promise<VerificationDocument | null> {
    const cases = await this.caseRepository.find({ where: { partnerId } });
    if (cases.length === 0) {
      return null;
    }

    const documents = await this.documentRepository.find({
      where: {
        verificationCaseId: In(cases.map((c) => c.id)),
        evidenceType: 'driving_license',
        authenticityStatus: 'verified',
      },
    });

    return documents.find((doc) => isDrivingLicenseDocumentValid(doc, now)) ?? null;
  }

  /**
   * Server-side face template match after on-device liveness (Req 14.8).
   * Stores a face_liveness verification_documents row when verified.
   */
  async verifyFaceLiveness(
    userId: string,
    dto: VerifyFaceLivenessDto,
  ): Promise<{ result: FaceLivenessResult; document: VerificationDocument }> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    const verificationCase = await this.caseRepository.findOne({
      where: { id: dto.caseId },
    });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${dto.caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (verificationCase.partnerId !== partner.id) {
      throw new ConflictException({
        code: 'CASE_PARTNER_MISMATCH',
        message: 'Verification case does not belong to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const reference = await this.documentRepository.findOne({
      where: { id: dto.referenceDocumentId },
    });
    if (!reference) {
      throw new NotFoundException({
        code: 'REFERENCE_DOCUMENT_NOT_FOUND',
        message: `Reference document '${dto.referenceDocumentId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const referenceCase = await this.caseRepository.findOne({
      where: { id: reference.verificationCaseId },
    });
    if (!referenceCase || referenceCase.partnerId !== partner.id) {
      throw new ConflictException({
        code: 'REFERENCE_DOCUMENT_MISMATCH',
        message: 'Reference document does not belong to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const livenessConfirmed = dto.livenessConfirmed !== false;
    if (!livenessConfirmed) {
      throw new ConflictException({
        code: 'FACE_LIVENESS_NOT_CONFIRMED',
        message: 'On-device face liveness must be confirmed before template matching',
        correlationId: crypto.randomUUID(),
      });
    }

    const match = await this.faceMatcherProvider.match({
      selfieBase64: dto.selfieBase64,
      referenceDocumentUrl: reference.documentUrl,
      referenceDocumentId: reference.id,
    });

    const result: FaceLivenessResult = {
      livenessConfirmed,
      matchScore: match.matchScore,
      matchThreshold: match.matchThreshold,
      verified: match.verified,
    };

    const document = await this.addDocument(dto.caseId, {
      evidenceType: FACE_LIVENESS_EVIDENCE_TYPE,
      documentUrl: `stub://face-liveness/${partner.id}/${Date.now()}`,
      authenticityStatus: result.verified ? 'verified' : 'failed',
      ocrData: {
        ...result,
        referenceDocumentId: reference.id,
        source: 'face_matcher',
      },
    });

    if (!result.verified) {
      throw new ConflictException({
        code: 'FACE_MATCH_FAILED',
        message: `Face match score ${result.matchScore} below threshold ${result.matchThreshold}`,
        correlationId: crypto.randomUUID(),
      });
    }

    return { result, document };
  }

  /**
   * High-risk categories (car_drivers, ambulance) require verified face liveness (Req 14.8).
   */
  async assertFaceLivenessGate(partnerId: string, categoryId: string): Promise<void> {
    const category = await this.catalogService.getCategory(categoryId);
    if (!HIGH_RISK_FACE_LIVENESS_SLUGS.has(category.slug)) {
      return;
    }

    const verified = await this.findVerifiedFaceLivenessForPartner(partnerId);
    if (!verified) {
      throw new ConflictException({
        code: 'FACE_LIVENESS_REQUIRED',
        message: `Category '${category.slug}' requires a verified face liveness result before approval`,
        correlationId: crypto.randomUUID(),
      });
    }
  }

  async findVerifiedFaceLivenessForPartner(
    partnerId: string,
  ): Promise<VerificationDocument | null> {
    const cases = await this.caseRepository.find({ where: { partnerId } });
    if (cases.length === 0) {
      return null;
    }

    const documents = await this.documentRepository.find({
      where: {
        verificationCaseId: In(cases.map((c) => c.id)),
        evidenceType: FACE_LIVENESS_EVIDENCE_TYPE,
        authenticityStatus: 'verified',
      },
    });

    return (
      documents.find((doc) => {
        const verified = doc.ocrData?.verified;
        return verified === true || verified === 'true';
      }) ?? null
    );
  }
}
