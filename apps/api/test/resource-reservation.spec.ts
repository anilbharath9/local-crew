import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ErrorCodes } from '@localcrew/shared-types';
import {
  AvailabilityService,
  intervalsOverlap,
} from '../src/availability/availability.service';
import { ReservationConflictError } from '../src/availability/errors/reservation-conflict.error';
import { ResourceReservation } from '../src/availability/entities/resource-reservation.entity';
import { StaffSkill } from '../src/availability/entities/staff-skill.entity';
import { Staff } from '../src/availability/entities/staff.entity';

const STAFF_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STAFF_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CAT_ELECTRICAL = '11111111-1111-4111-8111-111111111111';
const CAT_PLUMBING = '22222222-2222-4222-8222-222222222222';
const BASE = new Date('2026-06-01T10:00:00.000Z');

function minutesFromBase(minutes: number): Date {
  return new Date(BASE.getTime() + minutes * 60_000);
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('AvailabilityService.reserveResources (Task 42 / 42.1)', () => {
  let staffStore: Map<string, Staff>;
  let skillsStore: StaffSkill[];
  let reservationsStore: ResourceReservation[];
  let seq: number;
  let mockDataSource: { transaction: ReturnType<typeof vi.fn> };
  let service: AvailabilityService;

  beforeEach(() => {
    staffStore = new Map([
      [
        STAFF_A,
        {
          id: STAFF_A,
          partnerId: 'partner-1',
          fullName: '[DEMO] Staff A',
          status: 'active',
        } as Staff,
      ],
      [
        STAFF_B,
        {
          id: STAFF_B,
          partnerId: 'partner-1',
          fullName: '[DEMO] Staff B',
          status: 'active',
        } as Staff,
      ],
    ]);
    skillsStore = [
      {
        id: 'skill-1',
        staffId: STAFF_A,
        categoryId: CAT_ELECTRICAL,
        skillTags: [],
        permittedVehicleTypes: [],
      } as StaffSkill,
      {
        id: 'skill-2',
        staffId: STAFF_A,
        categoryId: CAT_PLUMBING,
        skillTags: [],
        permittedVehicleTypes: [],
      } as StaffSkill,
    ];
    reservationsStore = [];
    seq = 1;

    const reservationRepo = {
      create: vi.fn((data: Partial<ResourceReservation>) => ({ ...data }) as ResourceReservation),
      save: vi.fn(async (entity: ResourceReservation) => {
        const saved = {
          ...entity,
          id: entity.id ?? `res-${String(seq++).padStart(4, '0')}`,
          createdAt: entity.createdAt ?? new Date(),
        } as ResourceReservation;
        reservationsStore.push(saved);
        return { ...saved };
      }),
    };

    const skillRepo = {
      find: vi.fn(async ({ where }: { where: { staffId: string } }) =>
        skillsStore.filter((s) => s.staffId === where.staffId).map((s) => ({ ...s })),
      ),
    };

    const manager = {
      query: vi.fn(async (sql: string, params: unknown[]) => {
        if (sql.includes('FROM staff') && sql.includes('partner_id') && sql.includes('FOR UPDATE')) {
          const partnerId = params[0] as string;
          return [...staffStore.values()]
            .filter((s) => s.partnerId === partnerId && s.status === 'active')
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((s) => ({ id: s.id }));
        }

        if (sql.includes('FROM staff') && sql.includes('FOR UPDATE')) {
          const ids = params[0] as string[];
          return ids
            .map((id) => staffStore.get(id))
            .filter((s): s is Staff => !!s && s.status === 'active')
            .map((s) => ({ id: s.id }));
        }

        if (sql.includes('FROM resource_reservations') && sql.includes('FOR UPDATE')) {
          const resourceType = params[0] as string;
          const resourceIds = params[1] as string[];
          const statuses = params[2] as string[];
          const startTime = params[3] as Date;
          const endTime = params[4] as Date;

          return reservationsStore
            .filter(
              (r) =>
                r.resourceType === resourceType &&
                resourceIds.includes(r.resourceId) &&
                statuses.includes(r.status) &&
                intervalsOverlap(r.startTime, r.endTime, startTime, endTime),
            )
            .map((r) => ({
              id: r.id,
              resource_id: r.resourceId,
              category_id: r.categoryId,
              start_time: r.startTime,
              end_time: r.endTime,
              status: r.status,
            }));
        }

        throw new Error(`Unexpected SQL: ${sql}`);
      }),
      getRepository: vi.fn((entity: unknown) => {
        if (entity === ResourceReservation) return reservationRepo;
        if (entity === StaffSkill) return skillRepo;
        throw new Error('Unexpected entity');
      }),
    };

    mockDataSource = {
      transaction: vi.fn(async (fn: (m: typeof manager) => Promise<unknown>) => fn(manager)),
    };

    service = new AvailabilityService(mockDataSource as any, { emit: vi.fn() } as any, {} as any);
  });

  it('creates a held reservation and decrements capacity in overlapping skill categories (Req 11.5)', async () => {
    const created = await service.reserveResources({
      staffIds: [STAFF_A],
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(0),
      endTime: minutesFromBase(60),
      status: 'confirmed',
    });

    expect(created).toHaveLength(2);
    expect(created.map((r) => r.categoryId).sort()).toEqual(
      [CAT_ELECTRICAL, CAT_PLUMBING].sort(),
    );
    expect(created.every((r) => r.resourceId === STAFF_A && r.status === 'confirmed')).toBe(true);
    expect(reservationsStore).toHaveLength(2);
  });

  it('rejects an overlapping confirmed window with 409 RESERVATION_CONFLICT', async () => {
    await service.reserveResources({
      staffIds: [STAFF_A],
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(0),
      endTime: minutesFromBase(60),
      status: 'confirmed',
    });

    try {
      await service.reserveResources({
        staffIds: [STAFF_A],
        categoryId: CAT_ELECTRICAL,
        startTime: minutesFromBase(30),
        endTime: minutesFromBase(90),
        status: 'confirmed',
      });
      expect.unreachable('expected RESERVATION_CONFLICT');
    } catch (err: any) {
      expect(err).toBeInstanceOf(ReservationConflictError);
      expect(err.getStatus()).toBe(409);
      expect(err.getResponse().code).toBe(ErrorCodes.RESERVATION_CONFLICT);
    }
  });

  it('allows non-overlapping windows for the same staff member', async () => {
    await service.reserveResources({
      staffIds: [STAFF_A],
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(0),
      endTime: minutesFromBase(60),
      status: 'confirmed',
    });

    const second = await service.reserveResources({
      staffIds: [STAFF_A],
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(60),
      endTime: minutesFromBase(120),
      status: 'confirmed',
    });

    expect(second.length).toBeGreaterThan(0);
    const confirmedPrimary = reservationsStore.filter(
      (r) => r.categoryId === CAT_ELECTRICAL && r.status === 'confirmed',
    );
    expect(confirmedPrimary).toHaveLength(2);
    expect(
      intervalsOverlap(
        confirmedPrimary[0]!.startTime,
        confirmedPrimary[0]!.endTime,
        confirmedPrimary[1]!.startTime,
        confirmedPrimary[1]!.endTime,
      ),
    ).toBe(false);
  });

  it('multi-worker partner: falls back to another free worker when preferred is reserved', async () => {
    await service.reserveResources({
      staffIds: [STAFF_A],
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(0),
      endTime: minutesFromBase(60),
      status: 'confirmed',
    });

    const fallback = await service.reserveResources({
      partnerId: 'partner-1',
      staffIds: [STAFF_A],
      quantity: 1,
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(0),
      endTime: minutesFromBase(60),
      status: 'confirmed',
    });

    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback.every((r) => r.resourceId === STAFF_B)).toBe(true);
    expect(fallback.some((r) => r.categoryId === CAT_ELECTRICAL)).toBe(true);
  });

  it('multi-worker partner: conflicts only when all workers are reserved', async () => {
    await service.reserveResources({
      staffIds: [STAFF_A, STAFF_B],
      categoryId: CAT_ELECTRICAL,
      startTime: minutesFromBase(0),
      endTime: minutesFromBase(60),
      status: 'confirmed',
    });

    try {
      await service.reserveResources({
        partnerId: 'partner-1',
        quantity: 1,
        categoryId: CAT_ELECTRICAL,
        startTime: minutesFromBase(0),
        endTime: minutesFromBase(60),
        status: 'confirmed',
      });
      expect.unreachable('expected RESERVATION_CONFLICT');
    } catch (err: any) {
      expect(err).toBeInstanceOf(ReservationConflictError);
      expect(err.getResponse().code).toBe(ErrorCodes.RESERVATION_CONFLICT);
    }
  });

  describe('Property 5 (partial): No double-booking (Task 42.1)', () => {
    it('never confirms two overlapping windows for the same resource; conflicts return 409', async () => {
      const rand = mulberry32(42012026);
      const confirmedByStaff = new Map<string, Array<{ start: Date; end: Date }>>();

      for (let trial = 0; trial < 60; trial++) {
        const staffId = rand() < 0.5 ? STAFF_A : STAFF_B;
        const startMin = Math.floor(rand() * 180);
        const duration = 15 + Math.floor(rand() * 90);
        const start = minutesFromBase(startMin);
        const end = minutesFromBase(startMin + duration);

        const existing = confirmedByStaff.get(staffId) ?? [];
        const shouldConflict = existing.some((w) =>
          intervalsOverlap(w.start, w.end, start, end),
        );

        try {
          const created = await service.reserveResources({
            staffIds: [staffId],
            categoryId: CAT_ELECTRICAL,
            startTime: start,
            endTime: end,
            status: 'confirmed',
          });

          expect(shouldConflict).toBe(false);
          expect(created.some((r) => r.categoryId === CAT_ELECTRICAL)).toBe(true);
          existing.push({ start, end });
          confirmedByStaff.set(staffId, existing);
        } catch (err: any) {
          expect(shouldConflict).toBe(true);
          expect(err).toBeInstanceOf(ReservationConflictError);
          expect(err.getResponse().code).toBe(ErrorCodes.RESERVATION_CONFLICT);
          expect(err.getStatus()).toBe(409);
        }
      }

      for (const windows of confirmedByStaff.values()) {
        for (let i = 0; i < windows.length; i++) {
          for (let j = i + 1; j < windows.length; j++) {
            expect(
              intervalsOverlap(
                windows[i]!.start,
                windows[i]!.end,
                windows[j]!.start,
                windows[j]!.end,
              ),
            ).toBe(false);
          }
        }
      }
    });
  });
});
