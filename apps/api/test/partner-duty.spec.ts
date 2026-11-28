import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ExecutionContext,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DutyService } from '../src/partner/duty.service';
import { DutyController } from '../src/partner/duty.controller';
import { Partner } from '../src/partner/entities/partner.entity';
import { PartnerDutySession } from '../src/partner/entities/partner-duty-session.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { Reflector } from '@nestjs/core';

describe('Partner Duty (Task 62)', () => {
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const partnerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  let partnersStore: Map<string, Partner>;
  let sessionsStore: PartnerDutySession[];
  let seq: number;
  let service: DutyService;
  let app: INestApplication;

  beforeEach(async () => {
    partnersStore = new Map();
    sessionsStore = [];
    seq = 1;

    partnersStore.set(partnerId, {
      id: partnerId,
      userId,
      partnerType: 'individual',
      displayName: 'Test Partner',
      status: 'approved',
      onboardingStep: 'complete',
      onboardingData: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Partner);

    const mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: { where: { userId?: string } }) => {
        if (where.userId) {
          for (const p of partnersStore.values()) {
            if (p.userId === where.userId) return { ...p };
          }
        }
        return null;
      }),
    };

    const mockSessionRepo = {
      findOne: vi.fn(async ({ where }: { where: { partnerId: string; endedAt: unknown } }) => {
        const open = sessionsStore.find(
          (s) => s.partnerId === where.partnerId && s.endedAt == null,
        );
        return open ? { ...open } : null;
      }),
      create: vi.fn((data: Partial<PartnerDutySession>) => ({ ...data }) as PartnerDutySession),
      save: vi.fn(async (session: PartnerDutySession) => {
        if (!session.id) session.id = `duty-${seq++}`;
        const idx = sessionsStore.findIndex((s) => s.id === session.id);
        if (idx >= 0) {
          sessionsStore[idx] = { ...session };
        } else {
          sessionsStore.push({ ...session });
        }
        return { ...session };
      }),
    };

    service = new DutyService(mockPartnerRepo as any, mockSessionRepo as any);

    const moduleRef = await Test.createTestingModule({
      controllers: [DutyController],
      providers: [
        { provide: DutyService, useValue: service },
        Reflector,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = { userId, role: 'partner', phone: '+919999900001', sessionId: 's1' };
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('PUT /partner/duty onDuty=true creates partner_duty_sessions row', async () => {
    const res = await request(app.getHttpServer())
      .put('/partner/duty')
      .send({ onDuty: true })
      .expect(200);

    expect(res.body.onDuty).toBe(true);
    expect(res.body.sessionId).toBeTruthy();
    expect(res.body.startedAt).toBeTruthy();
    expect(res.body.endedAt).toBeNull();
    expect(sessionsStore).toHaveLength(1);
    expect(sessionsStore[0]!.endedAt).toBeNull();
    expect(sessionsStore[0]!.partnerId).toBe(partnerId);
  });

  it('PUT /partner/duty onDuty=false ends the open session', async () => {
    await service.updateDuty(userId, { onDuty: true });
    expect(sessionsStore[0]!.endedAt).toBeNull();

    const res = await request(app.getHttpServer())
      .put('/partner/duty')
      .send({ onDuty: false })
      .expect(200);

    expect(res.body.onDuty).toBe(false);
    expect(res.body.endedAt).toBeTruthy();
    expect(sessionsStore[0]!.endedAt).toBeInstanceOf(Date);
  });

  it('does not create a second open session when already On Duty', async () => {
    await service.updateDuty(userId, { onDuty: true });
    const first = await service.updateDuty(userId, { onDuty: true });
    expect(sessionsStore).toHaveLength(1);
    expect(first.sessionId).toBe(sessionsStore[0]!.id);
  });

  it('returns 404 when partner profile is missing', async () => {
    partnersStore.clear();
    await expect(service.updateDuty(userId, { onDuty: true })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('GET /partner/duty reports Off Duty when no open session', async () => {
    const res = await request(app.getHttpServer()).get('/partner/duty').expect(200);
    expect(res.body).toEqual({
      onDuty: false,
      sessionId: null,
      startedAt: null,
      endedAt: null,
    });
  });
});
