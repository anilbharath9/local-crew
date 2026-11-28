import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { CatalogService } from '../catalog/catalog.service';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';
import { VerificationCase } from '../verification/entities/verification-case.entity';
import {
  VerificationReview,
  VerificationReviewDecision,
} from '../verification/entities/verification-review.entity';
import {
  HIGH_RISK_FACE_LIVENESS_SLUGS,
  VerificationService,
} from '../verification/verification.service';
import { AdminAuditEvent } from './entities/admin-audit-event.entity';
import {
  ListVerificationCasesQueryDto,
  SubmitVerificationReviewDto,
} from './dto/verification-review.dto';

export interface ReviewActorContext {
  adminId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AdminVerificationService {
  constructor(
    @InjectRepository(VerificationCase)
    private readonly caseRepository: Repository<VerificationCase>,
    @InjectRepository(VerificationReview)
    private readonly reviewRepository: Repository<VerificationReview>,
    @InjectRepository(AdminAuditEvent)
    private readonly auditRepository: Repository<AdminAuditEvent>,
    @InjectRepository(PartnerServiceEnrollment)
    private readonly enrollmentRepository: Repository<PartnerServiceEnrollment>,
    private readonly verificationService: VerificationService,
    private readonly catalogService: CatalogService,
  ) {}

  async listCases(query: ListVerificationCasesQueryDto): Promise<VerificationCase[]> {
    const where: Record<string, string> = {};
    if (query.status) {
      where.status = query.status;
    }
    if (query.category_id) {
      where.categoryId = query.category_id;
    }
    if (query.assigned_reviewer_id) {
      where.assignedReviewerId = query.assigned_reviewer_id;
    }

    return this.caseRepository.find({
      where,
      order: { updatedAt: 'DESC' },
    });
  }

  /**
   * Admin review decision: writes immutable verification_reviews + admin_audit_events,
   * enforces secondary approval for high-risk categories (Req 24.3), then transitions.
   */
  async submitReview(
    caseId: string,
    dto: SubmitVerificationReviewDto,
    actor: ReviewActorContext,
  ): Promise<{
    verificationCase: VerificationCase;
    review: VerificationReview;
    audit: AdminAuditEvent;
    awaitingSecondaryApproval: boolean;
  }> {
    const verificationCase = await this.caseRepository.findOne({ where: { id: caseId } });
    if (!verificationCase) {
      throw new NotFoundException({
        code: 'VERIFICATION_CASE_NOT_FOUND',
        message: `Verification case '${caseId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (verificationCase.status !== 'pending_human_review') {
      throw new ConflictException({
        code: 'INVALID_REVIEW_STATE',
        message: `Case must be in pending_human_review (got '${verificationCase.status}')`,
        correlationId: crypto.randomUUID(),
      });
    }

    const category = await this.catalogService.getCategory(verificationCase.categoryId);
    const isHighRisk = HIGH_RISK_FACE_LIVENESS_SLUGS.has(category.slug);

    const review = await this.reviewRepository.save(
      this.reviewRepository.create({
        verificationCaseId: caseId,
        reviewerId: actor.adminId,
        decision: dto.decision as VerificationReviewDecision,
        notes: dto.notes ?? null,
        checklistResults: dto.checklist_results ?? null,
      }),
    );

    let awaitingSecondaryApproval = false;
    let twoPersonApproved = false;
    let targetState: 'approved' | 'rejected' | 'needs_correction' | null = null;

    if (dto.decision === 'reject') {
      targetState = 'rejected';
      if (!verificationCase.assignedReviewerId) {
        verificationCase.assignedReviewerId = actor.adminId;
      }
    } else if (dto.decision === 'request_corrections') {
      targetState = 'needs_correction';
      if (!verificationCase.assignedReviewerId) {
        verificationCase.assignedReviewerId = actor.adminId;
      }
    } else if (dto.decision === 'approve') {
      if (isHighRisk) {
        if (!verificationCase.assignedReviewerId) {
          // Primary reviewer — secondary still required (Req 24.3).
          verificationCase.assignedReviewerId = actor.adminId;
          awaitingSecondaryApproval = true;
          targetState = null;
        } else if (verificationCase.assignedReviewerId === actor.adminId) {
          throw new ConflictException({
            code: 'SECONDARY_APPROVER_REQUIRED',
            message:
              'High-risk category requires a different secondary reviewer before approval',
            correlationId: crypto.randomUUID(),
          });
        } else {
          verificationCase.secondaryReviewerId = actor.adminId;
          twoPersonApproved = true;
          targetState = 'approved';
        }
      } else {
        verificationCase.assignedReviewerId = actor.adminId;
        targetState = 'approved';
      }
    }

    await this.caseRepository.save(verificationCase);

    const audit = await this.auditRepository.save(
      this.auditRepository.create({
        adminId: actor.adminId,
        action: `verification_review_${dto.decision}`,
        targetType: 'verification_case',
        targetId: caseId,
        details: {
          decision: dto.decision,
          notes: dto.notes ?? null,
          checklistResults: dto.checklist_results ?? null,
          categorySlug: category.slug,
          awaitingSecondaryApproval,
          reviewId: review.id,
        },
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
        twoPersonApproved,
        approverId: twoPersonApproved ? actor.adminId : null,
      }),
    );

    let updatedCase = verificationCase;
    if (targetState) {
      updatedCase = await this.verificationService.transitionCase(caseId, targetState, {
        actorId: actor.adminId,
        actorType: 'admin',
        source: 'admin',
        reason: dto.notes ?? `Admin review decision: ${dto.decision}`,
      });
    } else {
      updatedCase = (await this.caseRepository.findOne({ where: { id: caseId } }))!;
    }

    return {
      verificationCase: updatedCase,
      review,
      audit,
      awaitingSecondaryApproval,
    };
  }

  /**
   * Listing publish eligibility depends on approved enrollment (Req 13.4).
   * Domain publish gate: ServiceListingService.publishListing (Task 39).
   */
  async isListingPublishEligible(partnerId: string, categoryId: string): Promise<boolean> {
    const enrollment = await this.enrollmentRepository.findOne({
      where: { partnerId, categoryId },
    });
    return enrollment?.status === 'approved';
  }
}
