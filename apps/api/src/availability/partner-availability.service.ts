import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Partner } from '../partner/entities/partner.entity';
import { AvailabilitySnapshot } from './entities/availability-snapshot.entity';
import { Staff } from './entities/staff.entity';
import { StaffSkill } from './entities/staff-skill.entity';
import { WorkSchedule } from './entities/work-schedule.entity';
import {
  CreateStaffDto,
  LocalityDto,
  UpdatePartnerAvailabilityDto,
  UpdateStaffCoverageDto,
  UpdateStaffShiftsDto,
  UpdateStaffSkillsDto,
  UpdateStaffStatusDto,
  VacationWindowDto,
  WorkingHoursDto,
} from './dto/partner-availability.dto';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export type PartnerAvailabilityView = {
  partnerId: string;
  partnerType: 'individual' | 'organization';
  acceptingNewJobs: boolean;
  workingHours: WorkingHoursDto[];
  vacations: VacationWindowDto[];
  locality: LocalityDto | null;
  /** Only when derived from reliable schedule data (Req 17.3). */
  nextFreeTime: string | null;
  remainingCapacity: number | null;
};

export type StaffRosterItem = {
  id: string;
  fullName: string;
  phoneE164: string | null;
  status: string;
  skills: Array<{
    id: string;
    categoryId: string;
    skillTags: string[];
    permittedVehicleTypes: string[];
  }>;
  shifts: WorkingHoursDto[];
  coverage: {
    coverageLabel: string | null;
    maxConcurrentJobs: number | null;
    assignmentRules: string | null;
    allowReplacements: boolean;
  };
};

@Injectable()
export class PartnerAvailabilityService {
  constructor(
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(WorkSchedule)
    private readonly workScheduleRepository: Repository<WorkSchedule>,
    @InjectRepository(Staff)
    private readonly staffRepository: Repository<Staff>,
    @InjectRepository(StaffSkill)
    private readonly staffSkillRepository: Repository<StaffSkill>,
    private readonly dataSource: DataSource,
  ) {}

  private async requirePartner(userId: string): Promise<Partner> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }
    return partner;
  }

  private readAccepting(partner: Partner): boolean {
    const raw = partner.onboardingData?.acceptingNewJobs;
    return raw === undefined ? true : Boolean(raw);
  }

  private readLocality(partner: Partner): LocalityDto | null {
    const locality = partner.onboardingData?.serviceLocality;
    if (!locality || typeof locality !== 'object') return null;
    return locality as LocalityDto;
  }

  private async loadWorkingHours(ownerType: 'partner' | 'staff', ownerId: string) {
    const rows = await this.workScheduleRepository.find({
      where: { ownerType, ownerId, isAvailable: true },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
    return rows
      .filter((r) => r.dayOfWeek !== null && r.dayOfWeek !== undefined)
      .map((r) => ({
        dayOfWeek: r.dayOfWeek as number,
        startTime: (r.startTime ?? '09:00').slice(0, 5),
        endTime: (r.endTime ?? '18:00').slice(0, 5),
        isAvailable: r.isAvailable,
      }));
  }

  private async loadVacations(ownerId: string): Promise<VacationWindowDto[]> {
    const rows = await this.workScheduleRepository.find({
      where: { ownerType: 'partner', ownerId, isAvailable: false },
      order: { effectiveFrom: 'ASC' },
    });
    return rows
      .filter((r) => r.dayOfWeek === null || r.dayOfWeek === undefined)
      .filter((r) => Boolean(r.effectiveTo))
      .map((r) => ({
        effectiveFrom: String(r.effectiveFrom).slice(0, 10),
        effectiveTo: String(r.effectiveTo).slice(0, 10),
      }));
  }

  private deriveNextFreeTime(workingHours: WorkingHoursDto[]): string | null {
    if (workingHours.length === 0) return null;
    const now = new Date();
    for (let offset = 0; offset < 7; offset += 1) {
      const d = new Date(now);
      d.setUTCDate(d.getUTCDate() + offset);
      const dow = d.getUTCDay();
      const windows = workingHours
        .filter((h) => h.dayOfWeek === dow && h.isAvailable !== false)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      for (const w of windows) {
        const [hh, mm] = w.startTime.split(':').map(Number);
        const start = new Date(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm, 0),
        );
        if (start.getTime() >= now.getTime()) {
          return start.toISOString();
        }
      }
    }
    return null;
  }

  async getAvailability(partnerUserId: string): Promise<PartnerAvailabilityView> {
    const partner = await this.requirePartner(partnerUserId);
    const workingHours = await this.loadWorkingHours('partner', partner.id);
    const vacations = await this.loadVacations(partner.id);
    const nextFreeTime = this.deriveNextFreeTime(workingHours);

    return {
      partnerId: partner.id,
      partnerType: partner.partnerType,
      acceptingNewJobs: this.readAccepting(partner),
      workingHours,
      vacations,
      locality: this.readLocality(partner),
      nextFreeTime,
      remainingCapacity: workingHours.length > 0 ? null : null,
    };
  }

  async updateAvailability(
    partnerUserId: string,
    dto: UpdatePartnerAvailabilityDto,
  ): Promise<PartnerAvailabilityView> {
    const partner = await this.requirePartner(partnerUserId);

    if (dto.locality) {
      if (dto.locality.type === 'radius' && !dto.locality.radiusKm) {
        throw new BadRequestException({
          code: 'LOCALITY_RADIUS_REQUIRED',
          message: 'radiusKm is required when locality type is radius',
          correlationId: crypto.randomUUID(),
        });
      }
      if (
        dto.locality.type === 'pincode' &&
        (!dto.locality.pincodes || dto.locality.pincodes.length === 0)
      ) {
        throw new BadRequestException({
          code: 'LOCALITY_PINCODES_REQUIRED',
          message: 'pincodes are required when locality type is pincode',
          correlationId: crypto.randomUUID(),
        });
      }
    }

    await this.dataSource.transaction(async (manager) => {
      const partnerRepo = manager.getRepository(Partner);
      const scheduleRepo = manager.getRepository(WorkSchedule);
      const snapshotRepo = manager.getRepository(AvailabilitySnapshot);

      const fresh = await partnerRepo.findOne({ where: { id: partner.id } });
      if (!fresh) {
        throw new NotFoundException({
          code: 'PARTNER_NOT_FOUND',
          message: 'Partner profile not found',
          correlationId: crypto.randomUUID(),
        });
      }

      const data = { ...(fresh.onboardingData ?? {}) };
      if (dto.acceptingNewJobs !== undefined) {
        data.acceptingNewJobs = dto.acceptingNewJobs;
      }
      if (dto.locality) {
        data.serviceLocality = dto.locality;
      }
      fresh.onboardingData = data;
      await partnerRepo.save(fresh);

      if (dto.acceptingNewJobs !== undefined) {
        const existingRows = await snapshotRepo.find({
          where: { ownerType: 'partner', ownerId: fresh.id },
          order: { lastUpdatedAt: 'DESC' },
          take: 1,
        });
        const existing = existingRows[0];
        const status = dto.acceptingNewJobs ? 'available' : 'paused';
        if (existing) {
          existing.status = status;
          existing.source = 'reported';
          existing.lastUpdatedAt = new Date();
          await snapshotRepo.save(existing);
        } else {
          await snapshotRepo.save(
            snapshotRepo.create({
              ownerType: 'partner',
              ownerId: fresh.id,
              status,
              source: 'reported',
              lastUpdatedAt: new Date(),
            }),
          );
        }
      }

      if (dto.workingHours) {
        await scheduleRepo
          .createQueryBuilder()
          .delete()
          .where('owner_type = :ownerType', { ownerType: 'partner' })
          .andWhere('owner_id = :ownerId', { ownerId: fresh.id })
          .andWhere('day_of_week IS NOT NULL')
          .execute();

        const today = new Date().toISOString().slice(0, 10);
        for (const hour of dto.workingHours) {
          await scheduleRepo.save(
            scheduleRepo.create({
              ownerType: 'partner',
              ownerId: fresh.id,
              dayOfWeek: hour.dayOfWeek,
              startTime: hour.startTime,
              endTime: hour.endTime,
              isAvailable: hour.isAvailable ?? true,
              effectiveFrom: today,
              effectiveTo: null,
            }),
          );
        }
      }

      if (dto.vacations) {
        await scheduleRepo
          .createQueryBuilder()
          .delete()
          .where('owner_type = :ownerType', { ownerType: 'partner' })
          .andWhere('owner_id = :ownerId', { ownerId: fresh.id })
          .andWhere('day_of_week IS NULL')
          .andWhere('is_available = false')
          .execute();

        for (const vac of dto.vacations) {
          if (vac.effectiveTo < vac.effectiveFrom) {
            throw new BadRequestException({
              code: 'INVALID_VACATION_WINDOW',
              message: 'effectiveTo must be on or after effectiveFrom',
              correlationId: crypto.randomUUID(),
            });
          }
          await scheduleRepo.save(
            scheduleRepo.create({
              ownerType: 'partner',
              ownerId: fresh.id,
              dayOfWeek: null,
              startTime: null,
              endTime: null,
              isAvailable: false,
              effectiveFrom: vac.effectiveFrom,
              effectiveTo: vac.effectiveTo,
            }),
          );
        }
      }
    });

    return this.getAvailability(partnerUserId);
  }

  async listTeam(partnerUserId: string): Promise<{
    partnerType: 'individual' | 'organization';
    staff: StaffRosterItem[];
  }> {
    const partner = await this.requirePartner(partnerUserId);
    const staffRows = await this.staffRepository.find({
      where: { partnerId: partner.id },
      relations: { skills: true },
      order: { createdAt: 'ASC' },
    });

    const coverageMap =
      (partner.onboardingData?.staffCoverage as Record<string, StaffRosterItem['coverage']>) ??
      {};

    const staff: StaffRosterItem[] = [];
    for (const row of staffRows) {
      const shifts = await this.loadWorkingHours('staff', row.id);
      const coverage = coverageMap[row.id] ?? {
        coverageLabel: null,
        maxConcurrentJobs: null,
        assignmentRules: null,
        allowReplacements: true,
      };
      staff.push({
        id: row.id,
        fullName: row.fullName,
        phoneE164: row.phoneE164 ?? null,
        status: row.status,
        skills: (row.skills ?? []).map((s) => ({
          id: s.id,
          categoryId: s.categoryId,
          skillTags: s.skillTags ?? [],
          permittedVehicleTypes: s.permittedVehicleTypes ?? [],
        })),
        shifts,
        coverage,
      });
    }

    return { partnerType: partner.partnerType, staff };
  }

  async createStaff(partnerUserId: string, dto: CreateStaffDto): Promise<StaffRosterItem> {
    const partner = await this.requirePartner(partnerUserId);
    if (partner.partnerType !== 'organization') {
      throw new ForbiddenException({
        code: 'ORG_PARTNER_REQUIRED',
        message: 'Staff roster management is available for organization partners',
        correlationId: crypto.randomUUID(),
      });
    }

    const created = await this.staffRepository.save(
      this.staffRepository.create({
        partnerId: partner.id,
        organizationId: partner.organizationId ?? null,
        fullName: dto.fullName.trim(),
        phoneE164: dto.phoneE164?.trim() || null,
        status: 'active',
      }),
    );

    return {
      id: created.id,
      fullName: created.fullName,
      phoneE164: created.phoneE164 ?? null,
      status: created.status,
      skills: [],
      shifts: [],
      coverage: {
        coverageLabel: null,
        maxConcurrentJobs: null,
        assignmentRules: null,
        allowReplacements: true,
      },
    };
  }

  private async requireOwnedStaff(partnerId: string, staffId: string): Promise<Staff> {
    const staff = await this.staffRepository.findOne({
      where: { id: staffId, partnerId },
      relations: { skills: true },
    });
    if (!staff) {
      throw new NotFoundException({
        code: 'STAFF_NOT_FOUND',
        message: `Staff '${staffId}' not found for this partner`,
        correlationId: crypto.randomUUID(),
      });
    }
    return staff;
  }

  async updateStaffStatus(
    partnerUserId: string,
    staffId: string,
    dto: UpdateStaffStatusDto,
  ): Promise<StaffRosterItem> {
    const partner = await this.requirePartner(partnerUserId);
    const staff = await this.requireOwnedStaff(partner.id, staffId);
    staff.status = dto.status;
    await this.staffRepository.save(staff);
    const team = await this.listTeam(partnerUserId);
    return team.staff.find((s) => s.id === staffId)!;
  }

  async updateStaffSkills(
    partnerUserId: string,
    staffId: string,
    dto: UpdateStaffSkillsDto,
  ): Promise<StaffRosterItem> {
    const partner = await this.requirePartner(partnerUserId);
    await this.requireOwnedStaff(partner.id, staffId);

    const existing = await this.staffSkillRepository.findOne({
      where: { staffId, categoryId: dto.categoryId },
    });
    if (existing) {
      existing.skillTags = dto.skillTags ?? existing.skillTags;
      existing.permittedVehicleTypes =
        dto.permittedVehicleTypes ?? existing.permittedVehicleTypes;
      await this.staffSkillRepository.save(existing);
    } else {
      await this.staffSkillRepository.save(
        this.staffSkillRepository.create({
          staffId,
          categoryId: dto.categoryId,
          skillTags: dto.skillTags ?? [],
          permittedVehicleTypes: dto.permittedVehicleTypes ?? [],
        }),
      );
    }

    const team = await this.listTeam(partnerUserId);
    return team.staff.find((s) => s.id === staffId)!;
  }

  async updateStaffShifts(
    partnerUserId: string,
    staffId: string,
    dto: UpdateStaffShiftsDto,
  ): Promise<StaffRosterItem> {
    const partner = await this.requirePartner(partnerUserId);
    await this.requireOwnedStaff(partner.id, staffId);

    await this.workScheduleRepository
      .createQueryBuilder()
      .delete()
      .where('owner_type = :ownerType', { ownerType: 'staff' })
      .andWhere('owner_id = :ownerId', { ownerId: staffId })
      .execute();

    const today = new Date().toISOString().slice(0, 10);
    for (const shift of dto.shifts) {
      await this.workScheduleRepository.save(
        this.workScheduleRepository.create({
          ownerType: 'staff',
          ownerId: staffId,
          dayOfWeek: shift.dayOfWeek,
          startTime: shift.startTime,
          endTime: shift.endTime,
          isAvailable: shift.isAvailable ?? true,
          effectiveFrom: today,
          effectiveTo: null,
        }),
      );
    }

    const team = await this.listTeam(partnerUserId);
    return team.staff.find((s) => s.id === staffId)!;
  }

  async updateStaffCoverage(
    partnerUserId: string,
    staffId: string,
    dto: UpdateStaffCoverageDto,
  ): Promise<StaffRosterItem> {
    const partner = await this.requirePartner(partnerUserId);
    await this.requireOwnedStaff(partner.id, staffId);

    const data = { ...(partner.onboardingData ?? {}) };
    const map = {
      ...((data.staffCoverage as Record<string, StaffRosterItem['coverage']>) ?? {}),
    };
    const prev = map[staffId] ?? {
      coverageLabel: null,
      maxConcurrentJobs: null,
      assignmentRules: null,
      allowReplacements: true,
    };
    map[staffId] = {
      coverageLabel:
        dto.coverageLabel !== undefined ? dto.coverageLabel : prev.coverageLabel,
      maxConcurrentJobs:
        dto.maxConcurrentJobs !== undefined
          ? dto.maxConcurrentJobs
          : prev.maxConcurrentJobs,
      assignmentRules:
        dto.assignmentRules !== undefined ? dto.assignmentRules : prev.assignmentRules,
      allowReplacements:
        dto.allowReplacements !== undefined
          ? dto.allowReplacements
          : prev.allowReplacements,
    };
    data.staffCoverage = map;
    partner.onboardingData = data;
    await this.partnerRepository.save(partner);

    const team = await this.listTeam(partnerUserId);
    return team.staff.find((s) => s.id === staffId)!;
  }
}

/** Helper for UI labels — exported for tests. */
export function dayLabel(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? `Day ${dayOfWeek}`;
}
