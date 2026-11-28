import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BookingService } from '../src/booking/booking.service';
import { Booking } from '../src/booking/entities/booking.entity';
import { BookingAssignment } from '../src/booking/entities/booking-assignment.entity';
import { BookingStatusEvent } from '../src/booking/entities/booking-status-event.entity';

const bookingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const partnerId = '33333333-3333-4333-8333-333333333333';
const categoryId = '55555555-5555-4555-8555-555555555555';
const preferredStaffId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const fallbackStaffId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const T0 = new Date('2026-06-15T10:00:00.000Z');
const T1 = new Date('2026-06-15T12:00:00.000Z');

describe('Multi-worker agent assignment (Req 11.3)', () => {
  let booking: Booking;
  let assignments: BookingAssignment[];
  let bookingService: BookingService;
  let reserveResources: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    booking = {
      id: bookingId,
      partnerId,
      categoryId,
      status: 'CONFIRMED',
      scheduledStart: T0,
      scheduledEnd: T1,
      correlationId: 'corr-1',
      assignments: [],
    } as Booking;
    assignments = [];

    reserveResources = vi.fn(async (input: any) => {
      // Preferred worker busy → AvailabilityService selects fallback under partnerId
      expect(input.partnerId).toBe(partnerId);
      expect(input.staffIds).toEqual([preferredStaffId]);
      return [
        {
          id: 'res-1',
          resourceType: 'staff',
          resourceId: fallbackStaffId,
          categoryId,
          status: 'confirmed',
        },
      ];
    });

    const mockBookingRepo = {
      findOne: vi.fn(async () => ({ ...booking, assignments: [...assignments] })),
      save: vi.fn(async (entity: any) => {
        Object.assign(booking, entity);
        return { ...booking };
      }),
    };

    const mockAssignmentRepo = {
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (entity: any) => {
        const saved = {
          id: `asg-${assignments.length + 1}`,
          assignedAt: new Date(),
          ...entity,
        } as BookingAssignment;
        assignments.push(saved);
        return { ...saved };
      }),
    };

    const mockStatusEventRepo = {
      create: vi.fn((d: any) => ({ ...d })),
      save: vi.fn(async (e: any) => e),
    };

    const txBookingRepo = {
      save: vi.fn(async (entity: any) => {
        Object.assign(booking, entity);
        return { ...booking };
      }),
    };

    const mockDataSource = {
      transaction: vi.fn(async (fn: any) =>
        fn({
          getRepository: (entity: unknown) => {
            if (entity === Booking) return txBookingRepo;
            if (entity === BookingStatusEvent) return mockStatusEventRepo;
            return mockStatusEventRepo;
          },
        }),
      ),
    };

    bookingService = new BookingService(
      mockBookingRepo as any,
      { findOne: vi.fn() } as any,
      mockAssignmentRepo as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn() } as any,
      { count: vi.fn().mockResolvedValue(0) } as any,
      { findOne: vi.fn(), create: vi.fn(), save: vi.fn(), createQueryBuilder: vi.fn() } as any,
      mockDataSource as any,
      {
        getCategory: vi.fn(async () => ({ id: categoryId, slug: 'electrical' })),
        getCategoryPolicyVersion: vi.fn().mockResolvedValue({ version: 1 }),
      } as any,
      { emit: vi.fn() } as any,
      { reserveResources, releaseReservationsByIds: vi.fn() } as any,
    );

    // transitionBooking will re-load booking; keep status updates in sync
    mockBookingRepo.findOne = vi.fn(async () => ({
      ...booking,
      assignments: [...assignments],
      category: { id: categoryId, slug: 'electrical' },
    }));
  });

  it('assigns a fallback worker when preferred is reserved and transitions to ASSIGNED', async () => {
    const result = await bookingService.assignStaff(
      bookingId,
      { staffIds: [preferredStaffId], quantity: 1 },
      {
        actorId: 'partner-user',
        actorType: 'partner',
        source: 'partner',
      },
    );

    expect(reserveResources).toHaveBeenCalledWith(
      expect.objectContaining({
        partnerId,
        staffIds: [preferredStaffId],
        quantity: 1,
        bookingId,
        status: 'confirmed',
      }),
    );
    expect(result.assignments).toHaveLength(1);
    expect(result.assignments[0]!.staffId).toBe(fallbackStaffId);
    expect(result.booking.status).toBe('ASSIGNED');
  });
});
