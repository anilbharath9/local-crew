import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Test } from '@nestjs/testing';
import {
  AvailabilityService,
  CHECK_IN_FRESHNESS_MS,
  resolveAvailabilityTruthLabel,
} from '../src/availability/availability.service';
import { ProvidersAvailabilityController } from '../src/availability/providers-availability.controller';

const PROVIDER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CHECKED_IN_AT = new Date('2026-06-15T10:00:00.000Z');

describe('Availability truth labels (Task 45 / 45.1)', () => {
  it('keeps fresh check_in available within the 15-minute window', () => {
    const now = new Date(CHECKED_IN_AT.getTime() + 14 * 60_000);
    const resolved = resolveAvailabilityTruthLabel(
      'available',
      'check_in',
      CHECKED_IN_AT,
      now,
    );
    expect(resolved).toEqual({ status: 'available', isStale: false });
  });

  it('forces stale when check_in is older than 15 minutes', () => {
    const now = new Date(CHECKED_IN_AT.getTime() + 16 * 60_000);
    const resolved = resolveAvailabilityTruthLabel(
      'available',
      'check_in',
      CHECKED_IN_AT,
      now,
    );
    expect(resolved).toEqual({ status: 'stale', isStale: true });
    expect(now.getTime() - CHECKED_IN_AT.getTime()).toBeGreaterThan(CHECK_IN_FRESHNESS_MS);
  });

  describe('integration: check-in → +16 minutes → API returns stale (Task 45.1)', () => {
    let snapshots: Array<{
      status: string;
      source: string;
      last_updated_at: Date;
    }>;
    let service: AvailabilityService;
    let controller: ProvidersAvailabilityController;

    beforeEach(async () => {
      snapshots = [
        {
          status: 'available',
          source: 'check_in',
          last_updated_at: CHECKED_IN_AT,
        },
      ];

      const dataSource = {
        query: vi.fn(async (sql: string, params: unknown[]) => {
          expect(sql).toContain('FROM availability_snapshots');
          expect(params[0]).toBe(PROVIDER_ID);
          return snapshots.map((row) => ({ ...row }));
        }),
        transaction: vi.fn(),
      };

      service = new AvailabilityService(
        dataSource as any,
        { emit: vi.fn() } as any,
        {} as any,
      );

      const moduleRef = await Test.createTestingModule({
        controllers: [ProvidersAvailabilityController],
        providers: [{ provide: AvailabilityService, useValue: service }],
      }).compile();

      controller = moduleRef.get(ProvidersAvailabilityController);
    });

    it('returns available immediately after check-in', async () => {
      const now = new Date(CHECKED_IN_AT.getTime() + 60_000);
      const view = await service.getAvailabilitySnapshot(PROVIDER_ID, now);
      expect(view.status).toBe('available');
      expect(view.isStale).toBe(false);
      expect(view.lastUpdatedAt).toBe(CHECKED_IN_AT.toISOString());
      expect(view.source).toBe('check_in');
    });

    it('returns stale (not available) after advancing mock time 16 minutes', async () => {
      const now = new Date(CHECKED_IN_AT.getTime() + 16 * 60_000);
      const view = await service.getAvailabilitySnapshot(PROVIDER_ID, now);

      expect(view.status).toBe('stale');
      expect(view.status).not.toBe('available');
      expect(view.isStale).toBe(true);
      expect(view.lastUpdatedAt).toBe(CHECKED_IN_AT.toISOString());
    });

    it('HTTP handler passes only provider id (no client TTL/now override)', async () => {
      const staleView = {
        providerId: PROVIDER_ID,
        status: 'stale' as const,
        source: 'check_in' as const,
        lastUpdatedAt: CHECKED_IN_AT.toISOString(),
        isStale: true,
      };
      const spy = vi.spyOn(service, 'getAvailabilitySnapshot').mockResolvedValue(staleView);

      const response = await controller.getAvailability(PROVIDER_ID);
      expect(response.status).toBe('stale');
      expect(response.status).not.toBe('available');
      expect(spy).toHaveBeenCalledWith(PROVIDER_ID);
      expect(spy.mock.calls[0]).toHaveLength(1);
    });

    it('returns unknown when no snapshot exists', async () => {
      snapshots = [];
      const view = await service.getAvailabilitySnapshot(PROVIDER_ID);
      expect(view).toEqual({
        providerId: PROVIDER_ID,
        status: 'unknown',
        source: 'none',
        lastUpdatedAt: null,
        isStale: false,
      });
    });
  });
});
