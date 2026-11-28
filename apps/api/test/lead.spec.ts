import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ConflictException,
  INestApplication,
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { LEAD_TRANSITIONS } from '@localcrew/shared-constants';
import { LeadState } from '@localcrew/shared-types';
import { LeadService } from '../src/lead/lead.service';
import { LeadController } from '../src/lead/lead.controller';
import { Lead } from '../src/lead/entities/lead.entity';
import { LeadRouting } from '../src/lead/entities/lead-routing.entity';
import { LeadResponse } from '../src/lead/entities/lead-response.entity';
import { Quote } from '../src/lead/entities/quote.entity';
import { ActivityEvent } from '../src/common/entities/activity-event.entity';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';

const ALL_LEAD_STATES: LeadState[] = [
  'DRAFT',
  'SUBMITTED',
  'ROUTED',
  'VIEWED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED',
  'QUOTED',
  'CUSTOMER_CONFIRMED',
  'CONVERTED_TO_BOOKING',
];

describe('LeadService & LeadController (Tasks 22, 22.1, 23)', () => {
  let leadsStore: Map<string, any>;
  let activityEventsStore: any[];
  let responsesStore: any[];
  let quotesStore: any[];
  let routingsStore: Array<{ leadId: string; partnerId: string }>;
  let transactionCount: number;

  let mockLeadRepo: any;
  let mockActivityRepo: any;
  let mockPartnerRepo: any;
  let mockRoutingRepo: any;
  let mockResponseRepo: any;
  let mockQuoteRepo: any;
  let mockDataSource: any;
  let mockCatalogService: any;
  let mockSearchService: any;
  let mockEventEmitter: any;
  let leadService: LeadService;

  const categoryId = '11111111-1111-4111-8111-111111111111';
  const customerId = '22222222-2222-4222-8222-222222222222';
  const partnerUserId = '44444444-4444-4444-8444-444444444444';
  const partnerId = '55555555-5555-4555-8555-555555555555';

  const electricalPolicy = {
    id: '33333333-3333-4333-8333-333333333333',
    categoryId,
    version: 1,
    questionSchema: {
      version: 1,
      fields: [
        {
          name: 'issue_type',
          label: 'Type of electrical work',
          type: 'select',
          required: true,
          options: ['repair', 'installation', 'wiring', 'inspection'],
        },
        { name: 'notes', label: 'Brief description', type: 'text', required: false },
      ],
    },
  };

  beforeEach(() => {
    leadsStore = new Map();
    activityEventsStore = [];
    responsesStore = [];
    quotesStore = [];
    routingsStore = [];
    transactionCount = 0;
    let idSeq = 1;

    mockLeadRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (entity: any) => {
        if (!entity.id) {
          entity.id = `00000000-0000-4000-8000-${String(idSeq++).padStart(12, '0')}`;
          entity.createdAt = new Date();
        }
        entity.updatedAt = new Date();
        leadsStore.set(entity.id, { ...entity });
        return { ...entity };
      }),
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const found = leadsStore.get(where.id);
          return found ? { ...found } : null;
        }
        if (where.idempotencyKey) {
          for (const lead of leadsStore.values()) {
            if (lead.idempotencyKey === where.idempotencyKey) {
              return { ...lead };
            }
          }
        }
        return null;
      }),
      find: vi.fn(async () => Array.from(leadsStore.values())),
    };

    mockActivityRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (event: any) => {
        const saved = {
          id: `evt-${activityEventsStore.length + 1}`,
          createdAt: new Date(),
          ...event,
        };
        activityEventsStore.push(saved);
        return saved;
      }),
    };

    mockPartnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.userId === partnerUserId) {
          return { id: partnerId, userId: partnerUserId, status: 'approved' };
        }
        return null;
      }),
    };

    mockRoutingRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (row: any) => {
        const exists = routingsStore.some(
          (r) => r.leadId === row.leadId && r.partnerId === row.partnerId,
        );
        if (!exists) {
          routingsStore.push({ leadId: row.leadId, partnerId: row.partnerId });
        }
        return { id: `route-${routingsStore.length}`, routedAt: new Date(), ...row };
      }),
      find: vi.fn(async ({ where }: any) => {
        return routingsStore.filter((r) => r.leadId === where.leadId);
      }),
      findOne: vi.fn(async ({ where }: any) => {
        return (
          routingsStore.find(
            (r) => r.leadId === where.leadId && r.partnerId === where.partnerId,
          ) ?? null
        );
      }),
    };

    mockResponseRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (resp: any) => {
        const saved = { id: `resp-${responsesStore.length + 1}`, respondedAt: new Date(), ...resp };
        responsesStore.push(saved);
        return saved;
      }),
    };

    mockQuoteRepo = {
      create: vi.fn((data: any) => ({ ...data })),
      save: vi.fn(async (quote: any) => {
        const saved = { id: `quote-${quotesStore.length + 1}`, createdAt: new Date(), ...quote };
        quotesStore.push(saved);
        return saved;
      }),
    };

    mockDataSource = {
      transaction: vi.fn(async (cb: (manager: any) => Promise<any>) => {
        transactionCount += 1;
        const manager = {
          getRepository: (entity: any) => {
            if (entity === Lead) return mockLeadRepo;
            if (entity === ActivityEvent) return mockActivityRepo;
            if (entity === LeadRouting) return mockRoutingRepo;
            if (entity === LeadResponse) return mockResponseRepo;
            if (entity === Quote) return mockQuoteRepo;
            throw new Error(`Unexpected repository requested: ${entity?.name}`);
          },
        };
        return cb(manager);
      }),
    };

    mockCatalogService = {
      getCategory: vi.fn().mockResolvedValue({ id: categoryId, slug: 'electrical' }),
      getCategoryPolicyVersion: vi.fn().mockResolvedValue(electricalPolicy),
    };

    mockSearchService = {
      searchProviders: vi.fn().mockResolvedValue({
        results: [
          { partnerId, listingId: 'listing-1', rankScore: 0.9 },
          { partnerId: 'partner-2', listingId: 'listing-2', rankScore: 0.8 },
          { partnerId, listingId: 'listing-3', rankScore: 0.7 }, // duplicate partner across 2 listings
        ],
        nextCursor: null,
        hasMore: false,
        sponsoredLabels: {},
      }),
    };

    mockEventEmitter = {
      emit: vi.fn(),
    };

    leadService = new LeadService(
      mockLeadRepo,
      mockActivityRepo,
      mockPartnerRepo,
      mockRoutingRepo,
      mockDataSource,
      mockCatalogService,
      mockSearchService,
      mockEventEmitter,
    );
  });

  it('creates a DRAFT lead with valid answers and writes an activity_event (to_state = DRAFT)', async () => {
    const lead = await leadService.createLead(
      customerId,
      {
        categoryId: 'electrical',
        answers: { issue_type: 'repair', notes: 'Socket sparking' },
      },
      '11111111-aaaa-4aaa-8aaa-111111111111',
    );

    expect(lead.status).toBe('DRAFT');
    expect(lead.catalogVersion).toBe(1);
    expect(lead.submittedAt).toBeUndefined();
    expect(activityEventsStore).toHaveLength(1);
    expect(activityEventsStore[0]).toMatchObject({
      entityType: 'lead',
      entityId: lead.id,
      fromState: null,
      toState: 'DRAFT',
      actorType: 'customer',
    });
  });

  it('rejects invalid questionnaire answers with 422 INVALID_ANSWER', async () => {
    await expect(
      leadService.createLead(customerId, {
        categoryId: 'electrical',
        answers: { issue_type: 'invalid_option' },
      }),
    ).rejects.toThrow(UnprocessableEntityException);

    await expect(
      leadService.createLead(customerId, {
        categoryId: 'electrical',
        answers: {},
      }),
    ).rejects.toThrow(UnprocessableEntityException);

    expect(leadsStore.size).toBe(0);
    expect(activityEventsStore).toHaveLength(0);
  });

  it('supports explicit DRAFT -> SUBMITTED transition setting submitted_at and writing activity_event in same transaction', async () => {
    const draft = await leadService.createLead(customerId, {
      categoryId: 'electrical',
      answers: { issue_type: 'wiring' },
    });

    const txBefore = transactionCount;
    const submitted = await leadService.submitLead(draft.id, customerId);
    expect(transactionCount).toBe(txBefore + 1);
    expect(submitted.status).toBe('SUBMITTED');
    expect(submitted.submittedAt).toBeInstanceOf(Date);
    expect(activityEventsStore).toHaveLength(2);
    expect(activityEventsStore[1]).toMatchObject({
      entityId: draft.id,
      fromState: 'DRAFT',
      toState: 'SUBMITTED',
    });
  });

  it('enforces idempotency: identical payload returns existing lead, different payload throws 409 DUPLICATE_REQUEST', async () => {
    const key = '22222222-bbbb-4bbb-8bbb-222222222222';
    const first = await leadService.createLead(
      customerId,
      {
        categoryId: 'electrical',
        answers: { issue_type: 'repair', notes: 'Fan issue' },
      },
      key,
    );

    const replay = await leadService.createLead(
      customerId,
      {
        categoryId: 'electrical',
        answers: { notes: 'Fan issue', issue_type: 'repair' },
      },
      key,
    );

    expect(replay.id).toBe(first.id);
    expect(leadsStore.size).toBe(1);

    await expect(
      leadService.createLead(
        customerId,
        {
          categoryId: 'electrical',
          answers: { issue_type: 'installation' },
        },
        key,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('requires authentication on POST /v1/leads (Req 3.2)', async () => {
    const mockGuard = {
      canActivate: vi.fn(() => false),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [LeadController],
      providers: [{ provide: LeadService, useValue: leadService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(mockGuard)
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    await request(app.getHttpServer())
      .post('/v1/leads')
      .send({ categoryId: 'electrical', answers: { issue_type: 'repair' } })
      .expect(403);

    await app.close();
  });

  it('auto-expires overdue leads as system actor when expires_at < NOW() (Task 23)', async () => {
    const lead = await leadService.createLead(customerId, {
      categoryId: 'electrical',
      answers: { issue_type: 'repair' },
      submit: true,
    });

    // Not yet expired -> 409 INVALID_TRANSITION
    const future = new Date('2026-12-01T00:00:00Z');
    const stored = leadsStore.get(lead.id);
    stored.expiresAt = future;
    leadsStore.set(lead.id, stored);

    await expect(
      leadService.expireLead(lead.id, new Date('2026-11-26T00:00:00Z')),
    ).rejects.toThrow(ConflictException);

    // Past expires_at -> system transitions to EXPIRED
    const expired = await leadService.expireLead(lead.id, new Date('2026-12-02T00:00:00Z'));
    expect(expired.status).toBe('EXPIRED');
    const lastEvent = activityEventsStore[activityEventsStore.length - 1];
    expect(lastEvent).toMatchObject({
      entityId: lead.id,
      actorId: null,
      actorType: 'system',
      fromState: 'SUBMITTED',
      toState: 'EXPIRED',
    });
  });

  it('handles partner accept, decline, and quote via POST /v1/leads/:id/respond (Task 23)', async () => {
    // 1. Create & submit & route lead 1 -> accept -> quote
    const lead1 = await leadService.createLead(customerId, {
      categoryId: 'electrical',
      answers: { issue_type: 'wiring' },
      submit: true,
    });
    await leadService.transitionLead(lead1.id, 'ROUTED', {
      actorId: null,
      actorType: 'system',
      source: 'system',
    });
    routingsStore.push({ leadId: lead1.id, partnerId });

    const moduleRef = await Test.createTestingModule({
      controllers: [LeadController],
      providers: [{ provide: LeadService, useValue: leadService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: any) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = {
            userId: partnerUserId,
            phone: '+919999900001',
            role: 'partner',
            sessionId: 'sess-1',
            mfaVerified: false,
          };
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    const acceptRes = await request(app.getHttpServer())
      .post(`/v1/leads/${lead1.id}/respond`)
      .send({ responseType: 'accept', reason: 'Available tomorrow morning' })
      .expect(201);
    expect(acceptRes.body.lead.status).toBe('ACCEPTED');
    expect(acceptRes.body.response.responseType).toBe('accept');

    const quoteRes = await request(app.getHttpServer())
      .post(`/v1/leads/${lead1.id}/respond`)
      .send({
        responseType: 'quote',
        amountPaise: 149900,
        quoteBasis: 'Standard wiring replacement',
      })
      .expect(201);
    expect(quoteRes.body.lead.status).toBe('QUOTED');
    expect(quoteRes.body.quote.amountPaise).toBe('149900');

    // 2. Create & route lead 2 -> decline
    const lead2 = await leadService.createLead(customerId, {
      categoryId: 'electrical',
      answers: { issue_type: 'repair' },
      submit: true,
    });
    await leadService.transitionLead(lead2.id, 'ROUTED', {
      actorId: null,
      actorType: 'system',
      source: 'system',
    });
    routingsStore.push({ leadId: lead2.id, partnerId });

    const declineRes = await request(app.getHttpServer())
      .post(`/v1/leads/${lead2.id}/respond`)
      .send({ responseType: 'decline', reason: 'Outside service hours' })
      .expect(201);
    expect(declineRes.body.lead.status).toBe('DECLINED');

    await app.close();
  });

  it('routes SUBMITTED lead to eligible partners via SearchService, deduplicates, writes activity_event, and emits lead.routed (Task 24)', async () => {
    const lead = await leadService.createLead(customerId, {
      categoryId: 'electrical',
      answers: { issue_type: 'wiring' },
      submit: true,
    });

    const route1 = await leadService.routeLead(lead.id, {
      location: { lat: 12.9716, lng: 77.5946 },
    });

    expect(mockSearchService.searchProviders).toHaveBeenCalledWith({
      category: categoryId,
      location: { lat: 12.9716, lng: 77.5946 },
      limit: 5,
    });
    expect(route1.lead.status).toBe('ROUTED');
    expect(route1.routedPartnerIds).toEqual([partnerId, 'partner-2']);
    expect(route1.totalRoutedCount).toBe(2);
    expect(routingsStore).toHaveLength(2);
    expect(mockEventEmitter.emit).toHaveBeenCalledWith('lead.routed', {
      leadId: lead.id,
      categoryId,
      partnerIds: [partnerId, 'partner-2'],
      correlationId: lead.correlationId,
    });
    expect(mockEventEmitter.emit).toHaveBeenCalledWith('lead.status_changed', {
      leadId: lead.id,
      customerId,
      fromState: 'SUBMITTED',
      toState: 'ROUTED',
      correlationId: lead.correlationId,
    });

    const lastEvent = activityEventsStore[activityEventsStore.length - 1];
    expect(lastEvent).toMatchObject({
      entityId: lead.id,
      fromState: 'SUBMITTED',
      toState: 'ROUTED',
    });

    // Second routing call with overlapping + 1 new partner must deduplicate existing ones
    mockSearchService.searchProviders.mockResolvedValueOnce({
      results: [
        { partnerId, listingId: 'listing-1', rankScore: 0.9 },
        { partnerId: 'partner-3', listingId: 'listing-4', rankScore: 0.75 },
      ],
      nextCursor: null,
      hasMore: false,
      sponsoredLabels: {},
    });

    const route2 = await leadService.routeLead(lead.id, {
      location: { lat: 12.9716, lng: 77.5946 },
    });

    expect(route2.routedPartnerIds).toEqual(['partner-3']);
    expect(route2.totalRoutedCount).toBe(3);
    expect(routingsStore).toHaveLength(3);
  });

  it('rejects routing a DRAFT lead with 409 INVALID_TRANSITION (Task 24)', async () => {
    const draft = await leadService.createLead(customerId, {
      categoryId: 'electrical',
      answers: { issue_type: 'repair' },
    });

    await expect(
      leadService.routeLead(draft.id, { location: { pincode: '560001' } }),
    ).rejects.toThrow(ConflictException);
  });

  describe('Property 1: Lead state machine validity (Task 22.1)', () => {
    function mulberry32(seed: number) {
      let a = seed;
      return () => {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    it('allows only legal transitions in LEAD_TRANSITIONS, writes 1 activity_event per success, and leaves state unchanged on illegal attempts', async () => {
      const rand = mulberry32(22012026);

      for (let trial = 0; trial < 50; trial++) {
        leadsStore.clear();
        activityEventsStore = [];

        const lead = await leadService.createLead(customerId, {
          categoryId: 'electrical',
          answers: { issue_type: 'inspection' },
        });
        let currentState: LeadState = 'DRAFT';
        let expectedEventCount = 1;

        for (let step = 0; step < 15; step++) {
          const target = ALL_LEAD_STATES[Math.floor(rand() * ALL_LEAD_STATES.length)]!;
          const isLegal = LEAD_TRANSITIONS[currentState].includes(target);

          if (isLegal) {
            const updated = await leadService.transitionLead(lead.id, target, {
              actorId: customerId,
              actorType: 'system',
              source: 'system',
            });
            expectedEventCount += 1;
            expect(updated.status).toBe(target);
            expect(activityEventsStore).toHaveLength(expectedEventCount);
            const lastEvent = activityEventsStore[activityEventsStore.length - 1];
            expect(lastEvent.fromState).toBe(currentState);
            expect(lastEvent.toState).toBe(target);
            currentState = target;
          } else {
            await expect(
              leadService.transitionLead(lead.id, target, {
                actorId: customerId,
                actorType: 'system',
                source: 'system',
              }),
            ).rejects.toThrow(ConflictException);

            expectedEventCount += 1;
            const persisted = leadsStore.get(lead.id);
            expect(persisted.status).toBe(currentState);
            expect(activityEventsStore).toHaveLength(expectedEventCount);
            const lastEvent = activityEventsStore[activityEventsStore.length - 1];
            expect(lastEvent.metadata?.type).toBe('transition_rejected');
          }
        }
      }
    });
  });
});
