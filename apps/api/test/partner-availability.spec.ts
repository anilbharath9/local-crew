import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PartnerAvailabilityService } from '../src/availability/partner-availability.service';

describe('PartnerAvailabilityService (Task 68)', () => {
  const partnerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  let partners: Map<string, any>;
  let schedules: any[];
  let snapshots: any[];
  let staffRows: any[];
  let skills: any[];
  let service: PartnerAvailabilityService;

  beforeEach(() => {
    partners = new Map();
    schedules = [];
    snapshots = [];
    staffRows = [];
    skills = [];

    partners.set(partnerId, {
      id: partnerId,
      userId,
      partnerType: 'organization',
      organizationId: 'org-1',
      onboardingData: {},
      displayName: 'Acme Team',
      status: 'approved',
    });

    const partnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.userId) {
          return [...partners.values()].find((p) => p.userId === where.userId) ?? null;
        }
        if (where.id) return partners.get(where.id) ?? null;
        return null;
      }),
      save: vi.fn(async (entity: any) => {
        partners.set(entity.id, { ...entity });
        return { ...entity };
      }),
    };

    const scheduleRepo = {
      find: vi.fn(async ({ where }: any) =>
        schedules.filter(
          (s) =>
            s.ownerType === where.ownerType &&
            s.ownerId === where.ownerId &&
            (where.isAvailable === undefined || s.isAvailable === where.isAvailable),
        ),
      ),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        const saved = { id: entity.id ?? `sch-${schedules.length + 1}`, ...entity };
        schedules.push(saved);
        return saved;
      }),
      createQueryBuilder: vi.fn(() => {
        const qb: any = {
          delete: vi.fn(() => qb),
          where: vi.fn(() => qb),
          andWhere: vi.fn(() => qb),
          execute: vi.fn(async () => {
            // wipe matching for tests: clear all partner day schedules when deleting
            schedules = schedules.filter((s) => false);
            return { affected: 1 };
          }),
        };
        return qb;
      }),
    };

    const snapshotRepo = {
      find: vi.fn(async () => snapshots),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        const saved = { id: entity.id ?? `snap-${snapshots.length + 1}`, ...entity };
        const idx = snapshots.findIndex((s) => s.id === saved.id);
        if (idx >= 0) snapshots[idx] = saved;
        else snapshots.push(saved);
        return saved;
      }),
    };

    const staffRepo = {
      find: vi.fn(async () =>
        staffRows.map((s) => ({
          ...s,
          skills: skills.filter((sk) => sk.staffId === s.id),
        })),
      ),
      findOne: vi.fn(async ({ where }: any) => {
        const found = staffRows.find(
          (s) => s.id === where.id && (!where.partnerId || s.partnerId === where.partnerId),
        );
        return found
          ? { ...found, skills: skills.filter((sk) => sk.staffId === found.id) }
          : null;
      }),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        if (!entity.id) {
          entity.id = `staff-${staffRows.length + 1}`;
          staffRows.push({ ...entity });
        } else {
          const idx = staffRows.findIndex((s) => s.id === entity.id);
          if (idx >= 0) staffRows[idx] = { ...entity };
        }
        return { ...entity };
      }),
    };

    const skillRepo = {
      findOne: vi.fn(async ({ where }: any) =>
        skills.find((s) => s.staffId === where.staffId && s.categoryId === where.categoryId) ??
        null,
      ),
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        if (!entity.id) {
          entity.id = `skill-${skills.length + 1}`;
          skills.push({ ...entity });
        }
        return { ...entity };
      }),
    };

    const dataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: (entity: any) => {
            const name = entity?.name;
            if (name === 'Partner') return partnerRepo;
            if (name === 'WorkSchedule') return scheduleRepo;
            if (name === 'AvailabilitySnapshot') return snapshotRepo;
            throw new Error(`Unexpected repo ${name}`);
          },
        };
        return cb(manager);
      }),
    };

    service = new PartnerAvailabilityService(
      partnerRepo as any,
      scheduleRepo as any,
      snapshotRepo as any,
      staffRepo as any,
      skillRepo as any,
      dataSource as any,
    );
  });

  it('returns defaults and updates acceptingNewJobs + working hours', async () => {
    const before = await service.getAvailability(userId);
    expect(before.acceptingNewJobs).toBe(true);
    expect(before.workingHours).toEqual([]);

    const after = await service.updateAvailability(userId, {
      acceptingNewJobs: false,
      workingHours: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', isAvailable: true },
      ],
      locality: { type: 'radius', radiusKm: 12, label: 'Madhapur' },
    });

    expect(after.acceptingNewJobs).toBe(false);
    expect(after.locality?.radiusKm).toBe(12);
    expect(after.workingHours).toHaveLength(1);
    expect(snapshots[0]?.status).toBe('paused');
  });

  it('creates staff for organization partners and updates skills', async () => {
    const created = await service.createStaff(userId, {
      fullName: 'Ravi Kumar',
      phoneE164: '+919999999999',
    });
    expect(created.fullName).toBe('Ravi Kumar');

    const withSkills = await service.updateStaffSkills(userId, created.id, {
      categoryId: 'cat-electrical',
      skillTags: ['wiring'],
    });
    expect(withSkills.skills[0]?.skillTags).toContain('wiring');
  });
});
