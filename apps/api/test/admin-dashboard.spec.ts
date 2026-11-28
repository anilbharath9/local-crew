import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DashboardService } from '../src/admin/dashboard.service';
import { DashboardController } from '../src/admin/dashboard.controller';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { AdminMfaGuard } from '../src/auth/guards/admin-mfa.guard';

function mockRepo(overrides: Record<string, unknown> = {}) {
  return {
    count: vi.fn().mockResolvedValue(0),
    findOne: vi.fn().mockResolvedValue(null),
    createQueryBuilder: vi.fn(() => ({
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getCount: vi.fn().mockResolvedValue(0),
      getRawMany: vi.fn().mockResolvedValue([]),
    })),
    ...overrides,
  };
}

describe('Admin Dashboard (Task 26 + 94)', () => {
  let mockPartnerRepo: ReturnType<typeof mockRepo>;
  let mockLeadRepo: ReturnType<typeof mockRepo>;
  let mockBookingRepo: ReturnType<typeof mockRepo>;
  let mockCallbackRepo: ReturnType<typeof mockRepo>;
  let mockChatRoomRepo: ReturnType<typeof mockRepo>;
  let mockPlatformConfigRepo: ReturnType<typeof mockRepo>;
  let dashboardService: DashboardService;

  beforeEach(() => {
    mockPartnerRepo = mockRepo({ count: vi.fn().mockResolvedValue(4) });
    const leadGetRawMany = vi
      .fn()
      .mockResolvedValueOnce([
        { key: 'plumbing', label: 'Plumbing', count: '5' },
        { key: 'electrical', label: 'Electrical', count: '2' },
      ])
      .mockResolvedValueOnce([{ key: 'Hyderabad', label: 'Hyderabad', count: '4' }]);

    mockLeadRepo = mockRepo({
      count: vi
        .fn()
        .mockResolvedValueOnce(12) // active leads
        .mockResolvedValueOnce(3), // unassigned
      createQueryBuilder: vi.fn(() => ({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        addSelect: vi.fn().mockReturnThis(),
        groupBy: vi.fn().mockReturnThis(),
        addGroupBy: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        getCount: vi.fn().mockResolvedValue(0),
        getRawMany: leadGetRawMany,
      })),
    });
    mockBookingRepo = mockRepo({
      count: vi.fn().mockResolvedValue(7),
      createQueryBuilder: vi.fn(() => ({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getCount: vi.fn().mockResolvedValue(2),
      })),
    });
    mockCallbackRepo = mockRepo({ count: vi.fn().mockResolvedValue(1) });
    mockChatRoomRepo = mockRepo({
      createQueryBuilder: vi.fn(() => ({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getCount: vi.fn().mockResolvedValue(6),
      })),
    });
    mockPlatformConfigRepo = mockRepo({
      findOne: vi.fn().mockResolvedValue({
        key: 'platform_incidents',
        value: [
          {
            id: 'inc-1',
            severity: 'warning',
            title: 'Payment latency',
            message: 'UPI webhooks delayed ~3m',
            active: true,
          },
          {
            id: 'inc-2',
            severity: 'info',
            title: 'Resolved',
            message: 'old',
            active: false,
          },
        ],
      }),
    });

    dashboardService = new DashboardService(
      mockPartnerRepo as any,
      mockLeadRepo as any,
      mockBookingRepo as any,
      mockCallbackRepo as any,
      mockChatRoomRepo as any,
      mockPlatformConfigRepo as any,
    );
  });

  async function buildTestApp(userPayload: {
    userId: string;
    role: 'customer' | 'partner' | 'admin';
    mfaVerified: boolean;
  }): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [
        { provide: DashboardService, useValue: dashboardService },
        Reflector,
        {
          provide: RolesGuard,
          useFactory: (reflector: Reflector) => new RolesGuard(reflector),
          inject: [Reflector],
        },
        AdminMfaGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = {
            ...userPayload,
            phone: '+919999900001',
            sessionId: 'sess-admin',
          };
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useFactory({
        factory: (reflector: Reflector) => new RolesGuard(reflector),
        inject: [Reflector],
      })
      .compile();

    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
    return app;
  }

  it('returns Command Center metrics, funnels, incidents, and fetched_at', async () => {
    const app = await buildTestApp({
      userId: 'admin-1',
      role: 'admin',
      mfaVerified: true,
    });

    const res = await request(app.getHttpServer())
      .get('/v1/admin/dashboard')
      .expect(200);

    expect(res.body.pending_kyc_count).toBe(4);
    expect(res.body.active_leads_count).toBe(12);
    expect(res.body.unassigned_leads_count).toBe(3);
    expect(res.body.overdue_callbacks_count).toBe(1);
    expect(res.body.late_bookings_count).toBe(2);
    expect(res.body.open_complaints_count).toBe(6);
    expect(res.body.active_bookings_count).toBe(7);
    expect(res.body.category_funnel).toEqual([
      { key: 'plumbing', label: 'Plumbing', count: 5 },
      { key: 'electrical', label: 'Electrical', count: 2 },
    ]);
    expect(res.body.city_funnel).toEqual([{ key: 'Hyderabad', label: 'Hyderabad', count: 4 }]);
    expect(res.body.platform_incidents).toEqual([
      {
        id: 'inc-1',
        severity: 'warning',
        title: 'Payment latency',
        message: 'UPI webhooks delayed ~3m',
        active: true,
      },
    ]);
    expect(typeof res.body.fetched_at).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.fetched_at))).toBe(false);

    await app.close();
  });

  it('rejects admin session without MFA verification (AdminMfaGuard -> 403)', async () => {
    const app = await buildTestApp({
      userId: 'admin-1',
      role: 'admin',
      mfaVerified: false,
    });

    await request(app.getHttpServer())
      .get('/v1/admin/dashboard')
      .expect(403);

    await app.close();
  });

  it('rejects non-admin roles (RolesGuard -> 403)', async () => {
    const app = await buildTestApp({
      userId: 'cust-1',
      role: 'customer',
      mfaVerified: true,
    });

    await request(app.getHttpServer())
      .get('/v1/admin/dashboard')
      .expect(403);

    await app.close();
  });
});
