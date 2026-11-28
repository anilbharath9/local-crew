import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, EntityManager, Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
  RESERVATION_EXPIRED_EVENT,
  type ReservationExpiredEventPayload,
} from '../realtime/domain-events';
import { SearchService } from '../search/search.service';
import type { LocationInput } from '../search/dto/search-providers.dto';
import { StaffSkill } from './entities/staff-skill.entity';
import {
  AvailabilitySource,
  AvailabilityStatus,
} from './entities/availability-snapshot.entity';
import {
  ReservationStatus,
  ResourceReservation,
  ResourceType,
} from './entities/resource-reservation.entity';
import { ReservationConflictError } from './errors/reservation-conflict.error';
import {
  DEFAULT_SHIFT_END,
  DEFAULT_SHIFT_START,
  TimeSlot,
  TimeWindow,
  computeDensityBasedSlots,
  computeMultiStaffProviderFreeWindows,
} from './slot-calculation';
import {
  CHECK_IN_FRESHNESS_MS,
  resolveAvailabilityTruthLabel,
  type AvailabilityTruthLabel,
} from './availability-truth';

export { CHECK_IN_FRESHNESS_MS, resolveAvailabilityTruthLabel, type AvailabilityTruthLabel };

export interface AvailabilitySnapshotView {
  providerId: string;
  status: AvailabilityTruthLabel;
  source: AvailabilitySource | 'none';
  lastUpdatedAt: string | null;
  /** True when a check_in snapshot exceeds the 15-minute freshness window. */
  isStale: boolean;
}

export interface GetTimeSlotsQuery {
  category: string;
  location: LocationInput;
  /** Calendar date YYYY-MM-DD (UTC day bounds for Phase 1). */
  date: string;
  /** Optional override for tests / clock injection (Req 11.6). */
  now?: Date;
}

export interface ReserveResourcesInput {
  /**
   * Explicit staff members to reserve (Req 11.1).
   * When `partnerId` is also set, these are preferred workers; busy ones
   * fall back to other active staff under that partner.
   */
  staffIds?: string[];
  /**
   * Multi-worker agent: reserve from this partner's active roster (Req 11.3).
   * Required when `staffIds` is omitted.
   */
  partnerId?: string;
  /** How many staff seats to reserve. Defaults to preferred list length or 1. */
  quantity?: number;
  categoryId: string;
  startTime: Date | string;
  endTime: Date | string;
  bookingId?: string | null;
  /** Defaults to `held`. */
  status?: ReservationStatus;
  /** Required for held reservations; sets `expires_at`. Defaults to now+5m when held. */
  expiresAt?: Date | string | null;
  resourceType?: Extract<ResourceType, 'staff'>;
  /**
   * Artists: equipment resource IDs that must all be reserved atomically with staff (Req 38.3).
   * Any conflict rolls back the entire transaction → 409 RESERVATION_CONFLICT.
   */
  equipmentIds?: string[];
}

const BLOCKING_STATUSES: ReservationStatus[] = ['held', 'confirmed'];

/** Half-open interval overlap: [aStart, aEnd) ∩ [bStart, bEnd) ≠ ∅ */
export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function isBlockingReservationStatus(status: ReservationStatus): boolean {
  return BLOCKING_STATUSES.includes(status);
}

/**
 * Availability aggregate root operations (Req 11.1, 11.5).
 * Capacity for overlapping skill categories is decremented in the same transaction.
 */
@Injectable()
export class AvailabilityService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly searchService: SearchService,
  ) {}

  /**
   * Transactionally lock staff, reject overlapping held/confirmed windows,
   * insert primary reservations, and decrement capacity across overlapping
   * skill categories (Req 11.1, 11.5).
   *
   * Multi-worker agents (Req 11.3): when `partnerId` is set, preferred
   * `staffIds` that are already reserved fall back to other active workers
   * on the same partner roster. Conflict only when remaining free capacity
   * cannot satisfy `quantity`.
   */
  async reserveResources(input: ReserveResourcesInput): Promise<ResourceReservation[]> {
    const preferredStaffIds = [...new Set((input.staffIds ?? []).filter(Boolean))];
    const equipmentIds = [...new Set((input.equipmentIds ?? []).filter(Boolean))];
    if (!input.partnerId && preferredStaffIds.length === 0 && equipmentIds.length === 0) {
      throw new BadRequestException({
        code: 'STAFF_REQUIRED',
        message: 'At least one staffId, partnerId, or equipmentId is required to reserve resources',
        correlationId: crypto.randomUUID(),
      });
    }

    const quantity =
      input.quantity ??
      (preferredStaffIds.length > 0 && !input.partnerId ? preferredStaffIds.length : 1);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new BadRequestException({
        code: 'INVALID_QUANTITY',
        message: 'quantity must be a positive integer',
        correlationId: crypto.randomUUID(),
      });
    }

    const startTime = toDate(input.startTime);
    const endTime = toDate(input.endTime);
    if (!(startTime.getTime() < endTime.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_TIME_WINDOW',
        message: 'Reservation endTime must be after startTime',
        correlationId: crypto.randomUUID(),
      });
    }

    const status: ReservationStatus = input.status ?? 'held';
    const expiresAt =
      status === 'held'
        ? input.expiresAt != null
          ? toDate(input.expiresAt)
          : new Date(Date.now() + 5 * 60 * 1000)
        : null;
    const resourceType: ResourceType = input.resourceType ?? 'staff';

    return this.dataSource.transaction(async (manager) => {
      const reservationRepo = manager.getRepository(ResourceReservation);
      const skillRepo = manager.getRepository(StaffSkill);
      const created: ResourceReservation[] = [];

      // Atomic equipment set first (Req 38.3) — any conflict aborts the whole transaction.
      if (equipmentIds.length > 0) {
        await this.assertResourcesFree(
          manager,
          'equipment',
          equipmentIds,
          startTime,
          endTime,
        );
        for (const equipmentId of equipmentIds) {
          const equipmentReservation = await reservationRepo.save(
            reservationRepo.create({
              bookingId: input.bookingId ?? null,
              resourceType: 'equipment',
              resourceId: equipmentId,
              categoryId: input.categoryId,
              startTime,
              endTime,
              status,
              expiresAt,
            }),
          );
          created.push(equipmentReservation);
        }
      }

      if (!input.partnerId && preferredStaffIds.length === 0) {
        return created;
      }

      const staffIds = input.partnerId
        ? await this.selectAvailableStaffForPartner(
            manager,
            input.partnerId,
            preferredStaffIds,
            quantity,
            resourceType,
            startTime,
            endTime,
          )
        : await this.selectExplicitStaffOrConflict(
            manager,
            preferredStaffIds,
            resourceType,
            startTime,
            endTime,
          );

      for (const staffId of staffIds) {
        const primary = await reservationRepo.save(
          reservationRepo.create({
            bookingId: input.bookingId ?? null,
            resourceType,
            resourceId: staffId,
            categoryId: input.categoryId,
            startTime,
            endTime,
            status,
            expiresAt,
          }),
        );
        created.push(primary);

        // Req 11.5: decrease capacity in all other skill categories for the same window
        const overlappingCategories = await this.overlappingSkillCategories(
          skillRepo,
          staffId,
          input.categoryId,
        );

        for (const categoryId of overlappingCategories) {
          const sibling = await reservationRepo.save(
            reservationRepo.create({
              bookingId: input.bookingId ?? null,
              resourceType,
              resourceId: staffId,
              categoryId,
              startTime,
              endTime,
              status,
              expiresAt,
            }),
          );
          created.push(sibling);
        }
      }

      return created;
    });
  }

  /**
   * Latest truth label for a provider (partner) id (Req 12.1–12.4).
   * Enforces the 15-minute check-in freshness window server-side.
   * `now` is for tests only — HTTP API never accepts a client clock/TTL override.
   */
  async getAvailabilitySnapshot(
    providerId: string,
    now: Date = new Date(),
  ): Promise<AvailabilitySnapshotView> {
    const rows: Array<{
      status: AvailabilityStatus;
      source: AvailabilitySource;
      last_updated_at: Date;
    }> = await this.dataSource.query(
      `SELECT status, source, last_updated_at
       FROM availability_snapshots
       WHERE owner_type = 'partner'
         AND owner_id = $1
       ORDER BY last_updated_at DESC
       LIMIT 1`,
      [providerId],
    );

    const row = rows[0];
    if (!row) {
      return {
        providerId,
        status: 'unknown',
        source: 'none',
        lastUpdatedAt: null,
        isStale: false,
      };
    }

    const lastUpdatedAt = new Date(row.last_updated_at);
    const resolved = resolveAvailabilityTruthLabel(
      row.status,
      row.source,
      lastUpdatedAt,
      now,
    );

    return {
      providerId,
      status: resolved.status,
      source: row.source,
      lastUpdatedAt: lastUpdatedAt.toISOString(),
      isStale: resolved.isStale,
    };
  }

  /**
   * Density-based slots for a category + location + date (Req 11.4, 11.6).
   * Uses SearchService geo-cluster of published listings, then free windows with
   * prep/travel buffers and shift limits. Never returns slots starting in the past.
   */
  async getTimeSlots(query: GetTimeSlotsQuery): Promise<TimeSlot[]> {
    const dateYmd = query.date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'date must be YYYY-MM-DD',
        correlationId: crypto.randomUUID(),
      });
    }

    const now = query.now ?? new Date();
    const searchPage = await this.searchService.searchProviders({
      category: query.category,
      location: query.location,
      limit: 50,
    });

    const providers = searchPage.results;
    if (providers.length === 0) {
      return [];
    }

    const partnerIds = [...new Set(providers.map((p) => p.partnerId))];
    const dayStart = new Date(`${dateYmd}T00:00:00.000Z`);
    const dayEnd = new Date(`${dateYmd}T23:59:59.999Z`);
    const dayOfWeek = dayStart.getUTCDay();

    const schedules = await this.loadPartnerSchedules(partnerIds, dateYmd, dayOfWeek);
    const staffBusyByPartner = await this.loadPartnerStaffBusyWindows(
      partnerIds,
      dayStart,
      dayEnd,
    );

    const providerFreeWindows: TimeWindow[][] = providers.map((provider) => {
      const schedule = schedules.get(provider.partnerId);
      const staffBusy = staffBusyByPartner.get(provider.partnerId) ?? [];
      // Req 11.3: one reserved worker must not mark the whole agent busy.
      return computeMultiStaffProviderFreeWindows(
        dateYmd,
        schedule?.startTime ?? DEFAULT_SHIFT_START,
        schedule?.endTime ?? DEFAULT_SHIFT_END,
        staffBusy,
      );
    });

    return computeDensityBasedSlots(providerFreeWindows, now);
  }

  /**
   * Release held reservations whose TTL has passed and restore capacity (Req 11.2).
   * Sibling category holds share the same `expires_at`, so they are released together.
   * Emits `reservation.expired` once per released row after the transaction commits.
   */
  async releaseExpiredReservations(now: Date = new Date()): Promise<ReservationExpiredEventPayload[]> {
    const releasedAt = now.toISOString();
    const rows: ExpiredReservationRow[] = await this.dataSource.transaction(async (manager) => {
      return manager.query(
        `UPDATE resource_reservations
         SET status = 'released'
         WHERE id IN (
           SELECT id FROM resource_reservations
           WHERE status = 'held'
             AND expires_at IS NOT NULL
             AND expires_at < $1
           FOR UPDATE
         )
         RETURNING id, resource_type, resource_id, category_id, booking_id, start_time, end_time`,
        [now],
      );
    });

    const payloads = rows.map((row) => toExpiredPayload(row, releasedAt));
    for (const payload of payloads) {
      this.eventEmitter.emit(RESERVATION_EXPIRED_EVENT, payload);
    }
    return payloads;
  }

  /**
   * Release specific reservations by id (e.g. recurring plan skip/pause capacity restore).
   */
  async releaseReservationsByIds(reservationIds: string[]): Promise<number> {
    const ids = [...new Set(reservationIds.filter(Boolean))];
    if (ids.length === 0) {
      return 0;
    }

    const result: Array<{ id: string }> = await this.dataSource.query(
      `UPDATE resource_reservations
       SET status = 'released'
       WHERE id = ANY($1::uuid[])
         AND status IN ('held', 'confirmed')
       RETURNING id`,
      [ids],
    );
    return result.length;
  }

  private async lockActiveStaff(manager: EntityManager, staffIds: string[]): Promise<void> {
    const rows: Array<{ id: string }> = await manager.query(
      `SELECT id FROM staff WHERE id = ANY($1::uuid[]) AND status = 'active' FOR UPDATE`,
      [staffIds],
    );

    if (rows.length !== staffIds.length) {
      const locked = new Set(rows.map((r) => r.id));
      const missing = staffIds.filter((id) => !locked.has(id));
      throw new NotFoundException({
        code: 'STAFF_NOT_AVAILABLE',
        message: 'One or more staff members are missing or not active',
        correlationId: crypto.randomUUID(),
        details: { staffIds: missing },
      });
    }
  }

  /** Lock full active roster for a multi-worker partner (deterministic order). */
  private async lockActiveStaffForPartner(
    manager: EntityManager,
    partnerId: string,
  ): Promise<string[]> {
    const rows: Array<{ id: string }> = await manager.query(
      `SELECT id FROM staff
       WHERE partner_id = $1 AND status = 'active'
       ORDER BY id ASC
       FOR UPDATE`,
      [partnerId],
    );
    return rows.map((r) => r.id);
  }

  /**
   * Prefer requested workers; if any are busy, assign other free workers
   * from the same partner. Conflict only when free capacity < quantity.
   */
  private async selectAvailableStaffForPartner(
    manager: EntityManager,
    partnerId: string,
    preferredStaffIds: string[],
    quantity: number,
    resourceType: ResourceType,
    startTime: Date,
    endTime: Date,
  ): Promise<string[]> {
    const roster = await this.lockActiveStaffForPartner(manager, partnerId);
    if (roster.length === 0) {
      throw new NotFoundException({
        code: 'STAFF_NOT_AVAILABLE',
        message: 'Partner has no active staff to assign',
        correlationId: crypto.randomUUID(),
        details: { partnerId },
      });
    }

    const rosterSet = new Set(roster);
    const missingPreferred = preferredStaffIds.filter((id) => !rosterSet.has(id));
    if (missingPreferred.length > 0) {
      throw new NotFoundException({
        code: 'STAFF_NOT_AVAILABLE',
        message: 'One or more preferred staff are missing or not on this partner roster',
        correlationId: crypto.randomUUID(),
        details: { staffIds: missingPreferred, partnerId },
      });
    }

    const preferredSet = new Set(preferredStaffIds);
    const ordered = [
      ...preferredStaffIds,
      ...roster.filter((id) => !preferredSet.has(id)),
    ];

    const conflicts = await this.findBlockingOverlaps(
      manager,
      resourceType,
      ordered,
      startTime,
      endTime,
    );
    const busy = new Set(conflicts.map((c) => c.resource_id));
    const free = ordered.filter((id) => !busy.has(id));

    if (free.length < quantity) {
      throw new ReservationConflictError(
        conflicts.map((c) => ({
          id: c.id,
          resourceId: c.resource_id,
          categoryId: c.category_id,
          startTime: c.start_time,
          endTime: c.end_time,
          status: c.status,
        })),
      );
    }

    return free.slice(0, quantity);
  }

  /** Assert equipment (or other) resources are free; throws 409 RESERVATION_CONFLICT. */
  private async assertResourcesFree(
    manager: EntityManager,
    resourceType: ResourceType,
    resourceIds: string[],
    startTime: Date,
    endTime: Date,
  ): Promise<void> {
    const conflicts = await this.findBlockingOverlaps(
      manager,
      resourceType,
      resourceIds,
      startTime,
      endTime,
    );
    if (conflicts.length > 0) {
      throw new ReservationConflictError(
        conflicts.map((c) => ({
          id: c.id,
          resourceId: c.resource_id,
          categoryId: c.category_id,
          startTime: c.start_time,
          endTime: c.end_time,
          status: c.status,
        })),
      );
    }
  }

  /** Strict path: every explicit staffId must be free (no partner fallback). */
  private async selectExplicitStaffOrConflict(
    manager: EntityManager,
    staffIds: string[],
    resourceType: ResourceType,
    startTime: Date,
    endTime: Date,
  ): Promise<string[]> {
    await this.lockActiveStaff(manager, staffIds);

    const conflicts = await this.findBlockingOverlaps(
      manager,
      resourceType,
      staffIds,
      startTime,
      endTime,
    );
    if (conflicts.length > 0) {
      throw new ReservationConflictError(
        conflicts.map((c) => ({
          id: c.id,
          resourceId: c.resource_id,
          categoryId: c.category_id,
          startTime: c.start_time,
          endTime: c.end_time,
          status: c.status,
        })),
      );
    }
    return staffIds;
  }

  private async findBlockingOverlaps(
    manager: EntityManager,
    resourceType: ResourceType,
    resourceIds: string[],
    startTime: Date,
    endTime: Date,
  ): Promise<
    Array<{
      id: string;
      resource_id: string;
      category_id: string;
      start_time: Date;
      end_time: Date;
      status: ReservationStatus;
    }>
  > {
    if (resourceIds.length === 0) {
      return [];
    }
    return manager.query(
      `SELECT id, resource_id, category_id, start_time, end_time, status
       FROM resource_reservations
       WHERE resource_type = $1
         AND resource_id = ANY($2::uuid[])
         AND status = ANY($3::text[])
         AND start_time < $5
         AND end_time > $4
       FOR UPDATE`,
      [resourceType, resourceIds, BLOCKING_STATUSES, startTime, endTime],
    );
  }

  private async overlappingSkillCategories(
    skillRepo: Repository<StaffSkill>,
    staffId: string,
    reservedCategoryId: string,
  ): Promise<string[]> {
    const skills = await skillRepo.find({ where: { staffId } });
    const categories = new Set(
      skills.map((s) => s.categoryId).filter((id) => id !== reservedCategoryId),
    );
    return [...categories];
  }

  private async loadPartnerSchedules(
    partnerIds: string[],
    dateYmd: string,
    dayOfWeek: number,
  ): Promise<Map<string, { startTime: string; endTime: string }>> {
    const rows: Array<{
      owner_id: string;
      start_time: string | null;
      end_time: string | null;
      day_of_week: number | null;
      is_available: boolean;
    }> = await this.dataSource.query(
      `SELECT owner_id, start_time::text AS start_time, end_time::text AS end_time,
              day_of_week, is_available
       FROM work_schedules
       WHERE owner_type = 'partner'
         AND owner_id = ANY($1::uuid[])
         AND is_available = true
         AND effective_from <= $2::date
         AND (effective_to IS NULL OR effective_to >= $2::date)
         AND (day_of_week IS NULL OR day_of_week = $3)`,
      [partnerIds, dateYmd, dayOfWeek],
    );

    const map = new Map<string, { startTime: string; endTime: string }>();
    for (const row of rows) {
      if (map.has(row.owner_id)) continue;
      map.set(row.owner_id, {
        startTime: row.start_time ?? DEFAULT_SHIFT_START,
        endTime: row.end_time ?? DEFAULT_SHIFT_END,
      });
    }
    return map;
  }

  /**
   * Per-partner list of per-staff busy windows (Req 11.3).
   * Partners with no active staff map to `[]` (zero capacity).
   * Partners with staff but no reservations map to one empty busy list per staff.
   */
  private async loadPartnerStaffBusyWindows(
    partnerIds: string[],
    dayStart: Date,
    dayEnd: Date,
  ): Promise<Map<string, TimeWindow[][]>> {
    if (partnerIds.length === 0) {
      return new Map();
    }

    const staffRows: Array<{ id: string; partner_id: string }> = await this.dataSource.query(
      `SELECT id, partner_id
       FROM staff
       WHERE partner_id = ANY($1::uuid[])
         AND status = 'active'
       ORDER BY partner_id ASC, id ASC`,
      [partnerIds],
    );

    const busyByStaff = new Map<string, TimeWindow[]>();
    for (const staff of staffRows) {
      busyByStaff.set(staff.id, []);
    }

    if (staffRows.length > 0) {
      const reservationRows: Array<{
        staff_id: string;
        start_time: Date;
        end_time: Date;
      }> = await this.dataSource.query(
        `SELECT rr.resource_id AS staff_id, rr.start_time, rr.end_time
         FROM resource_reservations rr
         WHERE rr.resource_type = 'staff'
           AND rr.resource_id = ANY($1::uuid[])
           AND rr.status = ANY($2::text[])
           AND rr.start_time < $4
           AND rr.end_time > $3`,
        [staffRows.map((s) => s.id), BLOCKING_STATUSES, dayStart, dayEnd],
      );

      for (const row of reservationRows) {
        const list = busyByStaff.get(row.staff_id);
        if (!list) continue;
        list.push({
          start: new Date(row.start_time),
          end: new Date(row.end_time),
        });
      }
    }

    const map = new Map<string, TimeWindow[][]>();
    for (const partnerId of partnerIds) {
      map.set(partnerId, []);
    }
    for (const staff of staffRows) {
      const list = map.get(staff.partner_id) ?? [];
      list.push(busyByStaff.get(staff.id) ?? []);
      map.set(staff.partner_id, list);
    }
    return map;
  }
}

interface ExpiredReservationRow {
  id: string;
  resource_type: string;
  resource_id: string;
  category_id: string;
  booking_id: string | null;
  start_time: Date | string;
  end_time: Date | string;
}

function toExpiredPayload(
  row: ExpiredReservationRow,
  releasedAt: string,
): ReservationExpiredEventPayload {
  return {
    reservationId: row.id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    categoryId: row.category_id,
    bookingId: row.booking_id ?? null,
    startTime: new Date(row.start_time).toISOString(),
    endTime: new Date(row.end_time).toISOString(),
    releasedAt,
  };
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}
