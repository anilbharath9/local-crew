import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  Controller,
  Get,
  Post,
  UseGuards,
  INestApplication,
  VersioningType,
  HttpCode,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { AdminMfaGuard } from '../src/auth/guards/admin-mfa.guard';
import { RequiresEnrollmentGuard } from '../src/auth/guards/requires-enrollment.guard';
import { Roles } from '../src/auth/decorators/roles.decorator';
import { RequiresEnrollment } from '../src/auth/decorators/requires-enrollment.decorator';
import { Session } from '../src/auth/entities/session.entity';
import { Partner } from '../src/partner/entities/partner.entity';

class TestAdminController {
  getDashboard() {
    return { ok: true };
  }
}
Get('dashboard')(
  TestAdminController.prototype,
  'getDashboard',
  Object.getOwnPropertyDescriptor(TestAdminController.prototype, 'getDashboard')!,
);
Controller('admin')(TestAdminController);
UseGuards(JwtAuthGuard, RolesGuard, AdminMfaGuard)(TestAdminController);
Roles('admin')(TestAdminController);

class TestPartnerController {
  postOnboarding() {
    return { ok: true };
  }

  performServiceAction() {
    return { ok: true };
  }
}
Post('onboarding')(
  TestPartnerController.prototype,
  'postOnboarding',
  Object.getOwnPropertyDescriptor(TestPartnerController.prototype, 'postOnboarding')!,
);
HttpCode(200)(
  TestPartnerController.prototype,
  'postOnboarding',
  Object.getOwnPropertyDescriptor(TestPartnerController.prototype, 'postOnboarding')!,
);
Post('services/:categorySlug/action')(
  TestPartnerController.prototype,
  'performServiceAction',
  Object.getOwnPropertyDescriptor(TestPartnerController.prototype, 'performServiceAction')!,
);
HttpCode(200)(
  TestPartnerController.prototype,
  'performServiceAction',
  Object.getOwnPropertyDescriptor(TestPartnerController.prototype, 'performServiceAction')!,
);
UseGuards(RequiresEnrollmentGuard)(
  TestPartnerController.prototype,
  'performServiceAction',
  Object.getOwnPropertyDescriptor(TestPartnerController.prototype, 'performServiceAction')!,
);
RequiresEnrollment()(
  TestPartnerController.prototype,
  'performServiceAction',
  Object.getOwnPropertyDescriptor(TestPartnerController.prototype, 'performServiceAction')!,
);
Controller('partner')(TestPartnerController);
UseGuards(JwtAuthGuard, RolesGuard)(TestPartnerController);
Roles('partner')(TestPartnerController);

describe('Task 15 & 15.1: RBAC Guards & Boundary Integration Tests', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const sessions = new Map<string, any>([
    [
      'sess-cust',
      {
        id: 'sess-cust',
        userId: 'cust-1',
        mfaVerified: false,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86400_000),
      },
    ],
    [
      'sess-part',
      {
        id: 'sess-part',
        userId: 'part-1',
        mfaVerified: false,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86400_000),
      },
    ],
    [
      'sess-admin',
      {
        id: 'sess-admin',
        userId: 'admin-1',
        mfaVerified: true,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86400_000),
      },
    ],
  ]);

  const approvedCategories = new Set<string>(['partner-1:electrical']);

  beforeAll(async () => {
    const sessionRepoMock = {
      findOne: vi.fn(({ where }) => Promise.resolve(sessions.get(where.id) ?? null)),
    };
    const partnerRepoMock = {
      findOne: vi.fn(({ where }) =>
        Promise.resolve(
          where.userId === 'part-1' ? { id: 'partner-1', userId: 'part-1' } : null,
        ),
      ),
    };
    const dataSourceMock = {
      query: vi.fn((_sql: string, params: [string, string]) => {
        const key = `${params[0]}:${params[1]}`;
        return Promise.resolve(approvedCategories.has(key) ? [{ id: 'enr-1' }] : []);
      }),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'test-rbac-secret-32-chars-minimum',
          signOptions: { expiresIn: '15m' },
        }),
      ],
      controllers: [TestAdminController, TestPartnerController],
      providers: [
        { provide: getRepositoryToken(Session), useValue: sessionRepoMock },
        { provide: getRepositoryToken(Partner), useValue: partnerRepoMock },
        { provide: DataSource, useValue: dataSourceMock },
        {
          provide: JwtAuthGuard,
          useFactory: (jwt: JwtService, repo: any) => new JwtAuthGuard(jwt, repo),
          inject: [JwtService, getRepositoryToken(Session)],
        },
        {
          provide: RolesGuard,
          useFactory: (reflector: Reflector) => new RolesGuard(reflector),
          inject: [Reflector],
        },
        AdminMfaGuard,
        {
          provide: RequiresEnrollmentGuard,
          useFactory: (reflector: Reflector, partnerRepo: any, ds: DataSource) =>
            new RequiresEnrollmentGuard(reflector, partnerRepo, ds),
          inject: [Reflector, getRepositoryToken(Partner), DataSource],
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();

    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  const signFor = (role: 'customer' | 'partner' | 'admin', sub: string, sessionId: string) =>
    jwtService.sign({ sub, phone: '+919999900001', role, sessionId });

  it('customer JWT -> /v1/admin/dashboard returns 403', async () => {
    const token = signFor('customer', 'cust-1', 'sess-cust');
    await request(app.getHttpServer())
      .get('/v1/admin/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('customer JWT -> /v1/partner/onboarding returns 403', async () => {
    const token = signFor('customer', 'cust-1', 'sess-cust');
    await request(app.getHttpServer())
      .post('/v1/partner/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('partner JWT -> /v1/admin/dashboard returns 403', async () => {
    const token = signFor('partner', 'part-1', 'sess-part');
    await request(app.getHttpServer())
      .get('/v1/admin/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('admin JWT -> /v1/partner/onboarding is role-restricted (returns 403)', async () => {
    const token = signFor('admin', 'admin-1', 'sess-admin');
    await request(app.getHttpServer())
      .post('/v1/partner/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('admin JWT with MFA -> /v1/admin/dashboard returns 200', async () => {
    const token = signFor('admin', 'admin-1', 'sess-admin');
    await request(app.getHttpServer())
      .get('/v1/admin/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('partner JWT -> /v1/partner/onboarding returns 200', async () => {
    const token = signFor('partner', 'part-1', 'sess-part');
    await request(app.getHttpServer())
      .post('/v1/partner/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('@RequiresEnrollment blocks unapproved category with 403 UNVERIFIED_SERVICE and allows approved category', async () => {
    const token = signFor('partner', 'part-1', 'sess-part');

    const denied = await request(app.getHttpServer())
      .post('/v1/partner/services/plumbing/action')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(denied.body.code).toBe('UNVERIFIED_SERVICE');

    await request(app.getHttpServer())
      .post('/v1/partner/services/electrical/action')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
