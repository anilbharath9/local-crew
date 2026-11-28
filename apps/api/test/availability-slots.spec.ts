import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AvailabilityService } from '../src/availability/availability.service';
import {
  computeDensityBasedSlots,
  computeMultiStaffProviderFreeWindows,
  computeProviderFreeWindows,
  computeSlotDuration,
  generateSlots,
  parseTimeOnDate,
} from '../src/availability/slot-calculation';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Density-based time slots (Task 44 / 44.1)', () => {
  it('maps density to 30 / 60 / 90 minute durations', () => {
    expect(computeSlotDuration(1)).toBe(90);
    expect(computeSlotDuration(2)).toBe(60);
    expect(computeSlotDuration(5)).toBe(60);
    expect(computeSlotDuration(6)).toBe(30);
  });

  it('subtracts prep+travel buffered busy time from the shift', () => {
    const free = computeProviderFreeWindows(
      '2026-06-15',
      '09:00:00',
      '18:00:00',
      [
        {
          start: parseTimeOnDate('2026-06-15', '12:00:00'),
          end: parseTimeOnDate('2026-06-15', '13:00:00'),
        },
      ],
      { prepMinutes: 15, travelBufferMinutes: 15 },
    );

    // Busy 12:00-13:00 expands to 11:30-13:30
    expect(free).toEqual([
      {
        start: parseTimeOnDate('2026-06-15', '09:00:00'),
        end: parseTimeOnDate('2026-06-15', '11:30:00'),
      },
      {
        start: parseTimeOnDate('2026-06-15', '13:30:00'),
        end: parseTimeOnDate('2026-06-15', '18:00:00'),
      },
    ]);
  });

  it('multi-worker agent stays free when another worker is available', () => {
    const free = computeMultiStaffProviderFreeWindows(
      '2026-06-15',
      '09:00:00',
      '18:00:00',
      [
        [
          {
            start: parseTimeOnDate('2026-06-15', '12:00:00'),
            end: parseTimeOnDate('2026-06-15', '13:00:00'),
          },
        ],
        [], // second worker fully free
      ],
      { prepMinutes: 15, travelBufferMinutes: 15 },
    );

    expect(free).toEqual([
      {
        start: parseTimeOnDate('2026-06-15', '09:00:00'),
        end: parseTimeOnDate('2026-06-15', '18:00:00'),
      },
    ]);
  });

  it('getTimeSlots uses geo-cluster providers and never returns past starts', async () => {
    const now = parseTimeOnDate('2026-06-15', '12:00:00');
    const partnerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const partnerB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    const searchService = {
      searchProviders: vi.fn(async () => ({
        results: [
          {
            listingId: 'listing-a',
            partnerId: partnerA,
            partnerDisplayName: '[DEMO] A',
            categoryId: 'cat-1',
            categorySlug: 'electrical',
            subcategory: null,
            title: 'A',
            description: null,
            pricingModel: 'quote-required',
            pricingLabel: null,
            leadSlaMinutes: 30,
            offeredContactMethods: ['call'],
            rankScore: 1,
            isSponsored: false,
          },
          {
            listingId: 'listing-b',
            partnerId: partnerB,
            partnerDisplayName: '[DEMO] B',
            categoryId: 'cat-1',
            categorySlug: 'electrical',
            subcategory: null,
            title: 'B',
            description: null,
            pricingModel: 'quote-required',
            pricingLabel: null,
            leadSlaMinutes: 30,
            offeredContactMethods: ['call'],
            rankScore: 0.9,
            isSponsored: false,
          },
        ],
        nextCursor: null,
        hasMore: false,
        sponsoredLabels: {},
      })),
    };

    const dataSource = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM work_schedules')) {
          return [
            {
              owner_id: partnerA,
              start_time: '09:00:00',
              end_time: '18:00:00',
              day_of_week: 1,
              is_available: true,
            },
            {
              owner_id: partnerB,
              start_time: '09:00:00',
              end_time: '18:00:00',
              day_of_week: 1,
              is_available: true,
            },
          ];
        }
        if (sql.includes('FROM staff')) {
          return [
            { id: 'staff-a1', partner_id: partnerA },
            { id: 'staff-b1', partner_id: partnerB },
          ];
        }
        if (sql.includes('FROM resource_reservations')) {
          return [];
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      }),
      transaction: vi.fn(),
    };

    const service = new AvailabilityService(
      dataSource as any,
      { emit: vi.fn() } as any,
      searchService as any,
    );

    const slots = await service.getTimeSlots({
      category: 'electrical',
      date: '2026-06-15',
      location: { city: 'Sircilla' },
      now,
    });

    expect(searchService.searchProviders).toHaveBeenCalled();
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.startTime.getTime() >= now.getTime())).toBe(true);
    // Two providers → density >= 2 → 60-minute slots
    expect(slots.every((s) => s.durationMinutes === 60)).toBe(true);
  });

  describe('Property 5 (partial): Density-based slots never in the past (Task 44.1)', () => {
    it('returns only slots with startTime >= now for arbitrary dates including the past', () => {
      const rand = mulberry32(44012026);
      const now = new Date('2026-06-15T12:00:00.000Z');

      for (let trial = 0; trial < 80; trial++) {
        const dayOffset = Math.floor(rand() * 10) - 5; // past, today, future
        const date = new Date(Date.UTC(2026, 5, 15 + dayOffset));
        const dateYmd = date.toISOString().slice(0, 10);

        const providerCount = 1 + Math.floor(rand() * 8);
        const providerFreeWindows = Array.from({ length: providerCount }, () => {
          const startHour = 8 + Math.floor(rand() * 4);
          const endHour = startHour + 2 + Math.floor(rand() * 6);
          return computeProviderFreeWindows(
            dateYmd,
            `${String(startHour).padStart(2, '0')}:00:00`,
            `${String(endHour).padStart(2, '0')}:00:00`,
            [],
          );
        });

        const slots = computeDensityBasedSlots(providerFreeWindows, now);
        for (const slot of slots) {
          expect(slot.startTime.getTime()).toBeGreaterThanOrEqual(now.getTime());
          expect([30, 60, 90]).toContain(slot.durationMinutes);
          expect(slot.endTime.getTime()).toBeGreaterThan(slot.startTime.getTime());
        }

        // Direct generateSlots also respects now
        const windowStart = parseTimeOnDate(dateYmd, '00:00:00');
        const windowEnd = parseTimeOnDate(dateYmd, '23:00:00');
        const raw = generateSlots(windowStart, windowEnd, 60, 1, now);
        expect(raw.every((s) => s.startTime.getTime() >= now.getTime())).toBe(true);
      }
    });
  });
});
