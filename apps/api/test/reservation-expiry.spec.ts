import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Job } from 'bullmq';
import { AvailabilityService } from '../src/availability/availability.service';
import {
  RESERVATION_EXPIRY_INTERVAL_MS,
  ReservationExpiryJob,
} from '../src/availability/reservation-expiry.job';
import { RESERVATION_EXPIRED_EVENT } from '../src/realtime/domain-events';

interface HoldRow {
  id: string;
  resource_type: string;
  resource_id: string;
  category_id: string;
  booking_id: string | null;
  start_time: Date;
  end_time: Date;
  status: string;
  expires_at: Date | null;
}

const NOW = new Date('2026-06-01T12:00:00.000Z');
const PAST = new Date('2026-06-01T11:00:00.000Z');
const FUTURE = new Date('2026-06-01T13:00:00.000Z');

describe('Reservation expiry (Task 43 / Req 11.2)', () => {
  let rows: HoldRow[];
  let emits: Array<{ event: string; payload: unknown }>;
  let service: AvailabilityService;

  beforeEach(() => {
    rows = [
      {
        id: 'hold-electrical',
        resource_type: 'staff',
        resource_id: 'staff-a',
        category_id: 'electrical',
        booking_id: 'booking-1',
        start_time: new Date('2026-06-01T14:00:00.000Z'),
        end_time: new Date('2026-06-01T15:00:00.000Z'),
        status: 'held',
        expires_at: PAST,
      },
      {
        id: 'hold-plumbing',
        resource_type: 'staff',
        resource_id: 'staff-a',
        category_id: 'plumbing',
        booking_id: 'booking-1',
        start_time: new Date('2026-06-01T14:00:00.000Z'),
        end_time: new Date('2026-06-01T15:00:00.000Z'),
        status: 'held',
        expires_at: PAST,
      },
      {
        id: 'hold-future',
        resource_type: 'staff',
        resource_id: 'staff-b',
        category_id: 'electrical',
        booking_id: null,
        start_time: new Date('2026-06-01T16:00:00.000Z'),
        end_time: new Date('2026-06-01T17:00:00.000Z'),
        status: 'held',
        expires_at: FUTURE,
      },
      {
        id: 'confirmed-past',
        resource_type: 'staff',
        resource_id: 'staff-c',
        category_id: 'electrical',
        booking_id: 'booking-2',
        start_time: new Date('2026-06-01T18:00:00.000Z'),
        end_time: new Date('2026-06-01T19:00:00.000Z'),
        status: 'confirmed',
        expires_at: PAST,
      },
    ];

    emits = [];
    const dataSource = {
      transaction: vi.fn(async (fn: (manager: unknown) => Promise<unknown>) =>
        fn({
          query: async (sql: string, params: unknown[]) => {
            expect(sql).toContain("SET status = 'released'");
            expect(sql).toContain("status = 'held'");
            expect(sql).toContain('FOR UPDATE');
            const now = params[0] as Date;
            const released = rows.filter(
              (row) =>
                row.status === 'held' &&
                row.expires_at != null &&
                row.expires_at.getTime() < now.getTime(),
            );
            for (const row of released) {
              row.status = 'released';
            }
            return released.map((row) => ({ ...row }));
          },
        }),
      ),
    };
    const eventEmitter = {
      emit: vi.fn((event: string, payload: unknown) => {
        emits.push({ event, payload });
        return true;
      }),
    };

    service = new AvailabilityService(dataSource as any, eventEmitter as any, {} as any);
  });

  it('releases only expired held rows, restores sibling capacity, and emits reservation.expired', async () => {
    const payloads = await service.releaseExpiredReservations(NOW);

    expect(payloads.map((p) => p.reservationId).sort()).toEqual([
      'hold-electrical',
      'hold-plumbing',
    ]);
    expect(emits).toHaveLength(2);
    expect(emits.every((e) => e.event === RESERVATION_EXPIRED_EVENT)).toBe(true);
    expect(rows.find((r) => r.id === 'hold-future')?.status).toBe('held');
    expect(rows.find((r) => r.id === 'confirmed-past')?.status).toBe('confirmed');
    expect(rows.filter((r) => r.status === 'released')).toHaveLength(2);
  });

  it('ReservationExpiryJob runs the release every processor tick on a 60s schedule', async () => {
    const release = vi.spyOn(service, 'releaseExpiredReservations').mockResolvedValue([
      {
        reservationId: 'hold-electrical',
        resourceType: 'staff',
        resourceId: 'staff-a',
        categoryId: 'electrical',
        bookingId: 'booking-1',
        startTime: '2026-06-01T14:00:00.000Z',
        endTime: '2026-06-01T15:00:00.000Z',
        releasedAt: NOW.toISOString(),
      },
    ]);
    const upsertJobScheduler = vi.fn(async () => ({}));
    const job = new ReservationExpiryJob(service, { upsertJobScheduler } as any);

    await job.onModuleInit();
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      'reservation-expiry-every-60s',
      { every: RESERVATION_EXPIRY_INTERVAL_MS },
      expect.objectContaining({ name: 'expire-held-reservations' }),
    );
    expect(RESERVATION_EXPIRY_INTERVAL_MS).toBe(60_000);

    const count = await job.process({} as Job);
    expect(count).toBe(1);
    expect(release).toHaveBeenCalledOnce();
  });
});
