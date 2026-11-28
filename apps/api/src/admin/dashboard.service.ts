import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Not, Repository } from 'typeorm';
import { BookingState, LeadState } from '@localcrew/shared-types';
import { Partner } from '../partner/entities/partner.entity';
import { Lead } from '../lead/entities/lead.entity';
import { CallbackRequest } from '../lead/entities/callback-request.entity';
import { Booking } from '../booking/entities/booking.entity';
import { ChatRoom } from '../chat/entities/chat-room.entity';
import { PlatformConfig, PlatformIncident } from './entities/platform-config.entity';

const TERMINAL_LEAD_STATES: LeadState[] = [
  'DECLINED',
  'EXPIRED',
  'CANCELLED',
  'CONVERTED_TO_BOOKING',
];

const TERMINAL_BOOKING_STATES: BookingState[] = [
  'CLOSED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_PARTNER',
  'NO_SHOW',
  'REFUNDED',
  'ADMIN_CLOSED',
];

/** Bookings past scheduled start that have not yet reached on-site states. */
const LATE_BOOKING_STATES: BookingState[] = [
  'REQUESTED',
  'AWAITING_PARTNER',
  'PARTNER_ACCEPTED',
  'CONFIRMED',
  'ASSIGNED',
  'EN_ROUTE',
];

const OPEN_CALLBACK_STATES = ['CALLBACK_REQUESTED', 'ACKNOWLEDGED', 'ATTEMPTED'] as const;

/** Callbacks older than this without resolution count as overdue. */
const CALLBACK_OVERDUE_MS = 2 * 60 * 60 * 1000;

export type FunnelBucket = {
  key: string;
  label: string;
  count: number;
};

export interface AdminDashboardMetrics {
  pending_kyc_count: number;
  active_leads_count: number;
  unassigned_leads_count: number;
  overdue_callbacks_count: number;
  late_bookings_count: number;
  open_complaints_count: number;
  /** Retained from Task 26 vertical slice. */
  active_bookings_count: number;
  category_funnel: FunnelBucket[];
  city_funnel: FunnelBucket[];
  platform_incidents: PlatformIncident[];
  fetched_at: string;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    @InjectRepository(CallbackRequest)
    private readonly callbackRepository: Repository<CallbackRequest>,
    @InjectRepository(ChatRoom)
    private readonly chatRoomRepository: Repository<ChatRoom>,
    @InjectRepository(PlatformConfig)
    private readonly platformConfigRepository: Repository<PlatformConfig>,
  ) {}

  /**
   * Live operational totals from the database (no caching — Req 21.1 / 21.2, Task 94).
   */
  async getDashboardMetrics(): Promise<AdminDashboardMetrics> {
    const overdueBefore = new Date(Date.now() - CALLBACK_OVERDUE_MS);
    const now = new Date();

    const [
      pendingKycCount,
      activeLeadsCount,
      activeBookingsCount,
      unassignedLeadsCount,
      overdueCallbacksCount,
      lateBookingsCount,
      openComplaintsCount,
      categoryRows,
      cityRows,
      incidentsConfig,
    ] = await Promise.all([
      this.partnerRepository.count({ where: { status: 'pending' } }),
      this.leadRepository.count({
        where: { status: Not(In(TERMINAL_LEAD_STATES)) },
      }),
      this.bookingRepository.count({
        where: { status: Not(In(TERMINAL_BOOKING_STATES)) },
      }),
      this.leadRepository.count({ where: { status: 'SUBMITTED' } }),
      this.callbackRepository.count({
        where: {
          status: In([...OPEN_CALLBACK_STATES]),
          requestedAt: LessThan(overdueBefore),
        },
      }),
      this.bookingRepository
        .createQueryBuilder('b')
        .where('b.status IN (:...statuses)', { statuses: LATE_BOOKING_STATES })
        .andWhere('b.scheduled_start IS NOT NULL')
        .andWhere('b.scheduled_start < :now', { now })
        .getCount(),
      this.chatRoomRepository
        .createQueryBuilder('room')
        .where('room.room_type = :roomType', { roomType: 'support' })
        .andWhere('room.queue_status IN (:...statuses)', {
          statuses: ['queued', 'assigned'],
        })
        .getCount(),
      this.leadRepository
        .createQueryBuilder('lead')
        .innerJoin('lead.category', 'category')
        .select('category.slug', 'key')
        .addSelect('category.display_name', 'label')
        .addSelect('COUNT(*)::int', 'count')
        .where('lead.status NOT IN (:...terminal)', { terminal: TERMINAL_LEAD_STATES })
        .groupBy('category.slug')
        .addGroupBy('category.display_name')
        .orderBy('count', 'DESC')
        .getRawMany<{ key: string; label: string; count: string }>(),
      this.leadRepository
        .createQueryBuilder('lead')
        .select(
          `COALESCE(NULLIF(lead.answers->>'city', ''), 'Unknown')`,
          'key',
        )
        .addSelect(
          `COALESCE(NULLIF(lead.answers->>'city', ''), 'Unknown')`,
          'label',
        )
        .addSelect('COUNT(*)::int', 'count')
        .where('lead.status NOT IN (:...terminal)', { terminal: TERMINAL_LEAD_STATES })
        .groupBy(`COALESCE(NULLIF(lead.answers->>'city', ''), 'Unknown')`)
        .orderBy('count', 'DESC')
        .getRawMany<{ key: string; label: string; count: string }>(),
      this.platformConfigRepository.findOne({ where: { key: 'platform_incidents' } }),
    ]);

    const platform_incidents = normalizeIncidents(incidentsConfig?.value);

    return {
      pending_kyc_count: pendingKycCount,
      active_leads_count: activeLeadsCount,
      unassigned_leads_count: unassignedLeadsCount,
      overdue_callbacks_count: overdueCallbacksCount,
      late_bookings_count: lateBookingsCount,
      open_complaints_count: openComplaintsCount,
      active_bookings_count: activeBookingsCount,
      category_funnel: categoryRows.map((row) => ({
        key: row.key,
        label: row.label,
        count: Number(row.count) || 0,
      })),
      city_funnel: cityRows.map((row) => ({
        key: row.key,
        label: row.label,
        count: Number(row.count) || 0,
      })),
      platform_incidents,
      fetched_at: new Date().toISOString(),
    };
  }
}

function normalizeIncidents(value: unknown): PlatformIncident[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item): PlatformIncident => {
      let severity: PlatformIncident['severity'] = 'info';
      if (item.severity === 'critical' || item.severity === 'warning' || item.severity === 'info') {
        severity = item.severity;
      }
      return {
        id: String(item.id ?? ''),
        severity,
        title: String(item.title ?? 'Incident'),
        message: String(item.message ?? ''),
        active: item.active !== false,
      };
    })
    .filter((item) => item.id && item.active);
}
