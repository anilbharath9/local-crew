import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { CatalogService } from '../catalog/catalog.service';
import { Organization } from './entities/organization.entity';
import { OrganizationMembership } from './entities/organization-membership.entity';
import { Partner } from './entities/partner.entity';
import { PartnerServiceEnrollment } from './entities/partner-service-enrollment.entity';
import {
  ONBOARDING_STEPS,
  OnboardingStep,
  UpsertOnboardingDto,
} from './dto/onboarding.dto';

function stepIndex(step: OnboardingStep): number {
  return ONBOARDING_STEPS.indexOf(step);
}

@Injectable()
export class OnboardingService {
  constructor(
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(PartnerServiceEnrollment)
    private readonly enrollmentRepository: Repository<PartnerServiceEnrollment>,
    private readonly catalogService: CatalogService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Upsert the partner's current onboarding step, validating required fields
   * and enforcing sequential progression (Req 13.1, 13.2, 13.3, 13.5).
   */
  async upsertOnboarding(userId: string, input: UpsertOnboardingDto): Promise<{
    partner: Partner;
    enrollments: PartnerServiceEnrollment[];
  }> {
    let partner = await this.partnerRepository.findOne({ where: { userId } });

    if (!partner) {
      if (input.step !== 'phone_verification') {
        throw new BadRequestException({
          code: 'ONBOARDING_STEP_INVALID',
          message: 'New partners must begin at phone_verification',
          correlationId: crypto.randomUUID(),
        });
      }
      partner = await this.partnerRepository.save(
        this.partnerRepository.create({
          userId,
          partnerType: 'individual',
          displayName: input.displayName?.trim() || 'Partner',
          status: 'pending',
          onboardingStep: 'phone_verification',
          onboardingData: {},
        }),
      );
    }

    this.assertStepProgression(partner.onboardingStep as OnboardingStep, input.step);

    switch (input.step) {
      case 'phone_verification':
        partner.onboardingStep = 'phone_verification';
        if (input.displayName?.trim()) {
          partner.displayName = input.displayName.trim();
        }
        break;

      case 'individual_or_org':
        await this.applyIndividualOrOrg(partner, input);
        break;

      case 'category_selection':
        await this.applyCategorySelection(partner, input);
        break;

      case 'address_and_coverage':
        this.applyAddressAndCoverage(partner, input);
        break;

      case 'evidence_upload':
        this.applyEvidenceUpload(partner, input);
        break;

      case 'consent':
        this.applyConsent(partner, input);
        break;
    }

    const saved = await this.partnerRepository.save(partner);
    const enrollments = await this.enrollmentRepository.find({
      where: { partnerId: saved.id },
    });

    return { partner: saved, enrollments };
  }

  async getOnboarding(userId: string): Promise<{
    partner: Partner;
    enrollments: PartnerServiceEnrollment[];
  }> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner onboarding has not started',
        correlationId: crypto.randomUUID(),
      });
    }
    const enrollments = await this.enrollmentRepository.find({
      where: { partnerId: partner.id },
    });
    return { partner, enrollments };
  }

  private assertStepProgression(current: OnboardingStep, target: OnboardingStep): void {
    const currentIdx = stepIndex(current);
    const targetIdx = stepIndex(target);
    if (currentIdx < 0 || targetIdx < 0) {
      throw new BadRequestException({
        code: 'ONBOARDING_STEP_INVALID',
        message: `Unknown onboarding step '${target}'`,
        correlationId: crypto.randomUUID(),
      });
    }
    // Allow updating the current step or advancing exactly one step.
    if (targetIdx > currentIdx + 1) {
      throw new ConflictException({
        code: 'ONBOARDING_STEP_SKIPPED',
        message: `Cannot skip from '${current}' to '${target}'`,
        correlationId: crypto.randomUUID(),
      });
    }
    // After consent is complete, allow returning to category_selection to enroll
    // another category while keeping prior approved enrollments (Req 13.5).
    if (current === 'consent' && target !== 'consent' && target !== 'category_selection') {
      throw new ConflictException({
        code: 'ONBOARDING_STEP_LOCKED',
        message: 'After consent, only category_selection may be reopened for additional enrollments',
        correlationId: crypto.randomUUID(),
      });
    }
  }

  private async applyIndividualOrOrg(partner: Partner, input: UpsertOnboardingDto): Promise<void> {
    if (!input.partnerType) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'partnerType is required for individual_or_org',
        correlationId: crypto.randomUUID(),
      });
    }
    if (!input.displayName?.trim()) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'displayName is required for individual_or_org',
        correlationId: crypto.randomUUID(),
      });
    }

    partner.partnerType = input.partnerType;
    partner.displayName = input.displayName.trim();
    partner.onboardingStep = 'individual_or_org';

    if (input.partnerType === 'organization') {
      if (!input.organization?.legalName || !input.organization.orgType) {
        throw new BadRequestException({
          code: 'ONBOARDING_FIELDS_REQUIRED',
          message: 'organization.legalName and organization.orgType are required for organization partners',
          correlationId: crypto.randomUUID(),
        });
      }

      await this.dataSource.transaction(async (manager) => {
        const orgRepo = manager.getRepository(Organization);
        const membershipRepo = manager.getRepository(OrganizationMembership);
        const partnerRepo = manager.getRepository(Partner);

        let org: Organization | null = null;
        if (partner.organizationId) {
          org = await orgRepo.findOne({ where: { id: partner.organizationId } });
        }
        if (!org) {
          org = orgRepo.create({
            legalName: input.organization!.legalName,
            orgType: input.organization!.orgType,
            gstin: input.organization!.gstin ?? null,
            pan: input.organization!.pan ?? null,
            registrationNumber: input.organization!.registrationNumber ?? null,
            status: 'pending',
          });
        } else {
          org.legalName = input.organization!.legalName;
          org.orgType = input.organization!.orgType;
          org.gstin = input.organization!.gstin ?? null;
          org.pan = input.organization!.pan ?? null;
          org.registrationNumber = input.organization!.registrationNumber ?? null;
        }
        org = await orgRepo.save(org);

        partner.organizationId = org.id;
        await partnerRepo.save(partner);

        const existingMembership = await membershipRepo.findOne({
          where: { organizationId: org.id, partnerId: partner.id },
        });
        if (!existingMembership) {
          await membershipRepo.save(
            membershipRepo.create({
              organizationId: org.id,
              partnerId: partner.id,
              role: 'owner',
              permissions: ['*'],
            }),
          );
        }
      });
    } else {
      partner.organizationId = null;
    }
  }

  private async applyCategorySelection(
    partner: Partner,
    input: UpsertOnboardingDto,
  ): Promise<void> {
    if (!input.categoryIds || input.categoryIds.length === 0) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'categoryIds is required for category_selection',
        correlationId: crypto.randomUUID(),
      });
    }

    const resolvedIds: string[] = [];
    for (const idOrSlug of input.categoryIds) {
      const category = await this.catalogService.getCategory(idOrSlug);
      resolvedIds.push(category.id);
    }

    for (const categoryId of resolvedIds) {
      const existing = await this.enrollmentRepository.findOne({
        where: { partnerId: partner.id, categoryId },
      });
      if (!existing) {
        // New category enrollments always start pending, even if the partner
        // is already approved for another category (Req 13.5).
        await this.enrollmentRepository.save(
          this.enrollmentRepository.create({
            partnerId: partner.id,
            categoryId,
            status: 'pending',
          }),
        );
      }
    }

    partner.onboardingData = {
      ...partner.onboardingData,
      categoryIds: resolvedIds,
    };
    partner.onboardingStep = 'category_selection';
  }

  private applyAddressAndCoverage(partner: Partner, input: UpsertOnboardingDto): void {
    if (!input.address || !input.coverage) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'address and coverage are required for address_and_coverage',
        correlationId: crypto.randomUUID(),
      });
    }
    if (input.coverage.type === 'radius' && !input.coverage.radiusKm) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'coverage.radiusKm is required when coverage.type is radius',
        correlationId: crypto.randomUUID(),
      });
    }
    if (
      input.coverage.type === 'pincode' &&
      (!input.coverage.pincodes || input.coverage.pincodes.length === 0)
    ) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'coverage.pincodes is required when coverage.type is pincode',
        correlationId: crypto.randomUUID(),
      });
    }

    partner.onboardingData = {
      ...partner.onboardingData,
      address: input.address,
      coverage: input.coverage,
    };
    partner.onboardingStep = 'address_and_coverage';
  }

  private applyEvidenceUpload(partner: Partner, input: UpsertOnboardingDto): void {
    if (!input.evidence || input.evidence.length === 0) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'evidence is required for evidence_upload',
        correlationId: crypto.randomUUID(),
      });
    }
    partner.onboardingData = {
      ...partner.onboardingData,
      evidence: input.evidence,
    };
    partner.onboardingStep = 'evidence_upload';
  }

  private applyConsent(partner: Partner, input: UpsertOnboardingDto): void {
    if (input.consentAccepted !== true) {
      throw new BadRequestException({
        code: 'ONBOARDING_FIELDS_REQUIRED',
        message: 'consentAccepted must be true to complete onboarding',
        correlationId: crypto.randomUUID(),
      });
    }
    partner.consentAcceptedAt = new Date();
    partner.status = 'pending';
    partner.onboardingStep = 'consent';
  }
}
