import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, Not, In, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { LEAD_TRANSITIONS } from '@localcrew/shared-constants';
import { LeadState } from '@localcrew/shared-types';
import { CatalogService } from '../catalog/catalog.service';
import { SearchService } from '../search/search.service';
import { LocationInput } from '../search/dto/search-providers.dto';
import { ActivityActorType, ActivityEvent } from '../common/entities/activity-event.entity';
import {
  LEAD_ROUTED_EVENT,
  LEAD_STATUS_CHANGED_EVENT,
  LeadRoutedEventPayload,
  LeadStatusChangedEventPayload,
} from '../realtime/domain-events';

export type { LeadRoutedEventPayload, LeadStatusChangedEventPayload };
import { Partner } from '../partner/entities/partner.entity';
import { Lead } from './entities/lead.entity';
import { LeadRouting } from './entities/lead-routing.entity';
import { LeadResponse } from './entities/lead-response.entity';
import { Quote } from './entities/quote.entity';
import { CreateLeadDto } from './dto/create-lead.dto';
import { RespondToLeadDto } from './dto/respond-lead.dto';
import {
  PartnerLeadDetail,
  PartnerLeadFeedItem,
  toPartnerLeadFeedItem,
} from './partner-lead.presenter';
import { validateAnswersAgainstSchema } from './question-validator';

export interface LeadTransitionActor {
  actorId: string | null;
  actorType: ActivityActorType;
  source: string;
  reason?: string;
  idempotencyKey?: string;
}

const TERMINAL_LEAD_STATES: LeadState[] = [
  'DECLINED',
  'EXPIRED',
  'CANCELLED',
  'CONVERTED_TO_BOOKING',
];

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(',')}}`;
}

export interface RouteLeadInput {
  location: LocationInput;
  maxPartners?: number;
  routingReason?: string;
}

export interface RouteLeadResult {
  lead: Lead;
  routedPartnerIds: string[];
  totalRoutedCount: number;
}

@Injectable()
export class LeadService {
  constructor(
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    @InjectRepository(ActivityEvent)
    private readonly activityEventRepository: Repository<ActivityEvent>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(LeadRouting)
    private readonly leadRoutingRepository: Repository<LeadRouting>,
    private readonly dataSource: DataSource,
    private readonly catalogService: CatalogService,
    private readonly searchService: SearchService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * List leads owned by the authenticated customer (newest first).
   */
  async listCustomerLeads(customerId: string): Promise<Lead[]> {
    return this.leadRepository.find({
      where: { customerId },
      relations: { category: true },
      order: { updatedAt: 'DESC' },
      take: 50,
    });
  }

  /**
   * Create a new lead in DRAFT state (and optionally transition DRAFT -> SUBMITTED).
   */
  async createLead(
    customerId: string,
    input: CreateLeadDto,
    idempotencyKey?: string,
  ): Promise<Lead> {
    const category = await this.catalogService.getCategory(input.categoryId);
    const policy = await this.catalogService.getCategoryPolicyVersion(category.id);

    if (idempotencyKey) {
      const existing = await this.leadRepository.findOne({
        where: { idempotencyKey },
      });
      if (existing) {
        const samePayload =
          existing.customerId === customerId &&
          existing.categoryId === category.id &&
          (existing.listingId ?? null) === (input.listingId ?? null) &&
          stableJson(existing.answers) === stableJson(input.answers) &&
          stableJson(existing.attachments ?? []) === stableJson(input.attachments ?? []);

        if (samePayload) {
          return existing;
        }

        throw new ConflictException({
          code: 'DUPLICATE_REQUEST',
          message: 'Idempotency-Key already used with a different payload',
          correlationId: crypto.randomUUID(),
        });
      }
    }

    const validatedAnswers = validateAnswersAgainstSchema(
      input.answers,
      policy.questionSchema,
    );

    const schemaMeta = policy.questionSchema as {
      beforeAfterMediaRequiresPermission?: boolean;
    };
    const hasAttachments = Array.isArray(input.attachments) && input.attachments.length > 0;
    if (
      schemaMeta.beforeAfterMediaRequiresPermission &&
      hasAttachments &&
      input.beforeAfterMediaPermission !== true
    ) {
      throw new BadRequestException({
        code: 'MEDIA_PERMISSION_REQUIRED',
        message:
          'Customer permission is required before attaching before/after media for this category',
        correlationId: crypto.randomUUID(),
      });
    }

    const correlationId = crypto.randomUUID();
    const savedDraft = await this.dataSource.transaction(async (manager) => {
      const leadRepo = manager.getRepository(Lead);
      const eventRepo = manager.getRepository(ActivityEvent);

      const draft = leadRepo.create({
        customerId,
        categoryId: category.id,
        listingId: input.listingId ?? null,
        status: 'DRAFT',
        answers: validatedAnswers,
        attachments: input.attachments ?? [],
        catalogVersion: policy.version,
        idempotencyKey: idempotencyKey ?? null,
        correlationId,
      });

      const saved = await leadRepo.save(draft);

      const draftEvent = eventRepo.create({
        entityType: 'lead',
        entityId: saved.id,
        actorId: customerId,
        actorType: 'customer',
        fromState: null,
        toState: 'DRAFT',
        source: 'customer',
        idempotencyKey: idempotencyKey ?? null,
        correlationId: saved.correlationId,
        metadata: { catalogVersion: policy.version },
      });
      await eventRepo.save(draftEvent);

      return saved;
    });

    if (input.submit) {
      return this.submitLead(savedDraft.id, customerId, idempotencyKey);
    }

    return savedDraft;
  }

  /**
   * Explicitly transition a DRAFT lead to SUBMITTED, setting submitted_at and writing an activity_event.
   */
  async submitLead(
    leadId: string,
    customerId: string,
    idempotencyKey?: string,
  ): Promise<Lead> {
    const lead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundException({
        code: 'LEAD_NOT_FOUND',
        message: `Lead '${leadId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (lead.customerId !== customerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the lead owner can submit this lead',
        correlationId: crypto.randomUUID(),
      });
    }

    return this.transitionLead(leadId, 'SUBMITTED', {
      actorId: customerId,
      actorType: 'customer',
      source: 'customer',
      idempotencyKey,
    });
  }

  /**
   * Enforce Lead state machine transitions against LEAD_TRANSITIONS and record activity_events
   * within the same database transaction (Req 8.1, 8.4).
   */
  async transitionLead(
    leadId: string,
    toState: LeadState,
    actor: LeadTransitionActor,
  ): Promise<Lead> {
    const lead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundException({
        code: 'LEAD_NOT_FOUND',
        message: `Lead '${leadId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const fromState = lead.status;
    const allowedTargets = LEAD_TRANSITIONS[fromState] ?? [];

    if (!allowedTargets.includes(toState)) {
      const rejectedEvent = this.activityEventRepository.create({
        entityType: 'lead',
        entityId: lead.id,
        actorId: actor.actorId,
        actorType: actor.actorType,
        fromState,
        toState: fromState,
        reason: actor.reason ?? null,
        source: actor.source,
        idempotencyKey: actor.idempotencyKey ?? null,
        correlationId: lead.correlationId,
        metadata: {
          type: 'transition_rejected',
          attemptedToState: toState,
        },
      });
      await this.activityEventRepository.save(rejectedEvent);

      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Illegal lead transition from '${fromState}' to '${toState}'`,
        correlationId: lead.correlationId,
      });
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const leadRepo = manager.getRepository(Lead);
      const eventRepo = manager.getRepository(ActivityEvent);

      lead.status = toState;
      if (toState === 'SUBMITTED' && !lead.submittedAt) {
        lead.submittedAt = new Date();
      }

      const saved = await leadRepo.save(lead);

      const event = eventRepo.create({
        entityType: 'lead',
        entityId: saved.id,
        actorId: actor.actorId,
        actorType: actor.actorType,
        fromState,
        toState,
        reason: actor.reason ?? null,
        source: actor.source,
        idempotencyKey: actor.idempotencyKey ?? null,
        correlationId: saved.correlationId,
        metadata: {},
      });
      await eventRepo.save(event);

      return saved;
    });

    this.emitLeadStatusChanged(updated, fromState, toState);
    return updated;
  }

  /**
   * Auto-expire a single lead when expires_at < NOW() using the system actor (Req 8.2).
   */
  async expireLead(leadId: string, now: Date = new Date()): Promise<Lead> {
    const lead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundException({
        code: 'LEAD_NOT_FOUND',
        message: `Lead '${leadId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (!lead.expiresAt || lead.expiresAt.getTime() >= now.getTime()) {
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: 'Lead has not reached its expiration timestamp',
        correlationId: lead.correlationId,
      });
    }

    return this.transitionLead(leadId, 'EXPIRED', {
      actorId: null,
      actorType: 'system',
      source: 'system',
      reason: 'Lead expired automatically after expires_at',
    });
  }

  /**
   * Batch auto-expire all overdue non-terminal leads (Req 8.2).
   */
  async expireOverdueLeads(now: Date = new Date()): Promise<Lead[]> {
    const overdue = await this.leadRepository.find({
      where: {
        status: Not(In(TERMINAL_LEAD_STATES)),
        expiresAt: LessThan(now),
      },
    });

    const expired: Lead[] = [];
    for (const lead of overdue) {
      if ((LEAD_TRANSITIONS[lead.status] ?? []).includes('EXPIRED')) {
        expired.push(await this.expireLead(lead.id, now));
      }
    }
    return expired;
  }

  /**
   * Partner lead inbox for the authenticated partner (Req 16.1, 16.3).
   */
  async listPartnerLeads(partnerUserId: string): Promise<PartnerLeadFeedItem[]> {
    const partner = await this.requirePartner(partnerUserId);
    const routings = await this.leadRoutingRepository.find({
      where: { partnerId: partner.id },
      relations: { lead: { customer: true, category: true } },
      order: { routedAt: 'DESC' },
    });

    const now = new Date();
    return routings
      .filter((routing) => routing.lead != null)
      .map((routing) => toPartnerLeadFeedItem(routing.lead, routing, now));
  }

  /**
   * Partner lead detail with masked customer phone (Req 16.3).
   */
  async getPartnerLead(partnerUserId: string, leadId: string): Promise<PartnerLeadDetail> {
    const partner = await this.requirePartner(partnerUserId);
    const routing = await this.leadRoutingRepository.findOne({
      where: { leadId, partnerId: partner.id },
      relations: { lead: { customer: true, category: true } },
    });
    if (!routing?.lead) {
      throw new ForbiddenException({
        code: 'LEAD_NOT_ROUTED_TO_PARTNER',
        message: 'Lead is not routed to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    const feed = toPartnerLeadFeedItem(routing.lead, routing);
    return {
      ...feed,
      answers: routing.lead.answers ?? {},
      attachments: routing.lead.attachments ?? [],
      submittedAt: routing.lead.submittedAt ? routing.lead.submittedAt.toISOString() : null,
      correlationId: routing.lead.correlationId,
    };
  }

  /**
   * Handle partner accept / decline / quote / alternate_slot on a routed lead (Req 8.3, 16.2).
   */
  async respondToLead(
    leadId: string,
    partnerUserId: string,
    input: RespondToLeadDto,
    idempotencyKey?: string,
  ): Promise<{ lead: Lead; response: LeadResponse; quote?: Quote }> {
    const partner = await this.requirePartner(partnerUserId);

    const routing = await this.leadRoutingRepository.findOne({
      where: { leadId, partnerId: partner.id },
    });
    if (!routing) {
      throw new ForbiddenException({
        code: 'LEAD_NOT_ROUTED_TO_PARTNER',
        message: 'Lead is not routed to this partner',
        correlationId: crypto.randomUUID(),
      });
    }

    if (input.responseType === 'quote' && !input.amountPaise) {
      throw new BadRequestException({
        code: 'INVALID_QUOTE',
        message: 'amountPaise is required when responseType is quote',
        correlationId: crypto.randomUUID(),
      });
    }

    if (input.responseType === 'decline' && !input.reason?.trim()) {
      throw new BadRequestException({
        code: 'DECLINE_REASON_REQUIRED',
        message: 'reason is required when declining a lead',
        correlationId: crypto.randomUUID(),
      });
    }

    if (
      input.responseType === 'alternate_slot' &&
      (!input.suggestedSlotStart || !input.suggestedSlotEnd)
    ) {
      throw new BadRequestException({
        code: 'ALTERNATE_SLOT_REQUIRED',
        message: 'suggestedSlotStart and suggestedSlotEnd are required for alternate_slot',
        correlationId: crypto.randomUUID(),
      });
    }

    let currentLead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!currentLead) {
      throw new NotFoundException({
        code: 'LEAD_NOT_FOUND',
        message: `Lead '${leadId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const actor = {
      actorId: partnerUserId,
      actorType: 'partner' as const,
      source: 'partner',
    };

    // Always mark viewed first when still ROUTED.
    if (currentLead.status === 'ROUTED') {
      currentLead = await this.transitionLead(leadId, 'VIEWED', actor);
    }

    let updatedLead = currentLead;

    if (input.responseType === 'accept') {
      updatedLead = await this.transitionLead(leadId, 'ACCEPTED', {
        ...actor,
        reason: input.reason,
        idempotencyKey,
      });
    } else if (input.responseType === 'decline') {
      updatedLead = await this.transitionLead(leadId, 'DECLINED', {
        ...actor,
        reason: input.reason,
        idempotencyKey,
      });
    } else if (input.responseType === 'quote') {
      // Legal path: VIEWED -> ACCEPTED -> QUOTED
      if (updatedLead.status === 'VIEWED') {
        updatedLead = await this.transitionLead(leadId, 'ACCEPTED', actor);
      }
      updatedLead = await this.transitionLead(leadId, 'QUOTED', {
        ...actor,
        reason: input.reason,
        idempotencyKey,
      });
    }
    // alternate_slot: record response while remaining VIEWED (or later non-terminal)

    const slotReason =
      input.responseType === 'alternate_slot'
        ? [
            input.reason?.trim(),
            `slot:${input.suggestedSlotStart}/${input.suggestedSlotEnd}`,
          ]
            .filter(Boolean)
            .join(' | ')
        : input.reason ?? null;

    return this.dataSource.transaction(async (manager) => {
      const responseRepo = manager.getRepository(LeadResponse);
      const quoteRepo = manager.getRepository(Quote);

      const response = responseRepo.create({
        leadId,
        partnerId: partner.id,
        responseType: input.responseType,
        reason: slotReason,
      });
      const savedResponse = await responseRepo.save(response);

      let savedQuote: Quote | undefined;
      if (input.responseType === 'quote') {
        const quote = quoteRepo.create({
          leadId,
          partnerId: partner.id,
          version: 1,
          amountPaise: String(input.amountPaise!),
          currency: input.currency ?? 'INR',
          breakdown: input.breakdown ?? {},
          quoteBasis: input.quoteBasis ?? null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          customerStatus: 'pending',
        });
        savedQuote = await quoteRepo.save(quote);
      }

      return {
        lead: updatedLead,
        response: savedResponse,
        ...(savedQuote ? { quote: savedQuote } : {}),
      };
    });
  }

  private async requirePartner(partnerUserId: string): Promise<Partner> {
    const partner = await this.partnerRepository.findOne({
      where: { userId: partnerUserId },
    });
    if (!partner) {
      throw new ForbiddenException({
        code: 'PARTNER_NOT_FOUND',
        message: 'No partner profile found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }
    return partner;
  }

  /**
   * Route a SUBMITTED (or already ROUTED) lead to eligible partners found via SearchService (PostGIS),
   * deduplicating partners already in lead_routing, transitioning lead -> ROUTED, writing an activity_event,
   * and emitting `lead.routed` on EventEmitter2 (Req 8.1, 16.4).
   */
  async routeLead(leadId: string, input: RouteLeadInput): Promise<RouteLeadResult> {
    const lead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundException({
        code: 'LEAD_NOT_FOUND',
        message: `Lead '${leadId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const statusBeforeRoute = lead.status;
    const alreadyRouted = statusBeforeRoute === 'ROUTED';
    if (!alreadyRouted && !(LEAD_TRANSITIONS[lead.status] ?? []).includes('ROUTED')) {
      const rejectedEvent = this.activityEventRepository.create({
        entityType: 'lead',
        entityId: lead.id,
        actorId: null,
        actorType: 'system',
        fromState: lead.status,
        toState: lead.status,
        source: 'system',
        correlationId: lead.correlationId,
        metadata: {
          type: 'transition_rejected',
          attemptedToState: 'ROUTED',
        },
      });
      await this.activityEventRepository.save(rejectedEvent);

      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Illegal lead transition from '${lead.status}' to 'ROUTED'`,
        correlationId: lead.correlationId,
      });
    }

    const searchPage = await this.searchService.searchProviders({
      category: lead.categoryId,
      location: input.location,
      limit: input.maxPartners ?? 5,
    });

    const candidatePartnerIds = Array.from(
      new Set(searchPage.results.map((r) => r.partnerId)),
    );

    const existingRoutings = await this.leadRoutingRepository.find({
      where: { leadId },
    });
    const existingPartnerIds = new Set(existingRoutings.map((r) => r.partnerId));
    const newPartnerIds = candidatePartnerIds.filter(
      (pid) => !existingPartnerIds.has(pid),
    );

    const updatedLead = await this.dataSource.transaction(async (manager) => {
      const routingRepo = manager.getRepository(LeadRouting);
      const leadRepo = manager.getRepository(Lead);
      const eventRepo = manager.getRepository(ActivityEvent);

      for (const pid of newPartnerIds) {
        const row = routingRepo.create({
          leadId,
          partnerId: pid,
          routingReason: input.routingReason ?? 'geospatial_match',
        });
        await routingRepo.save(row);
      }

      if (!alreadyRouted) {
        const fromState = lead.status;
        lead.status = 'ROUTED';
        const savedLead = await leadRepo.save(lead);

        const event = eventRepo.create({
          entityType: 'lead',
          entityId: savedLead.id,
          actorId: null,
          actorType: 'system',
          fromState,
          toState: 'ROUTED',
          source: 'system',
          correlationId: savedLead.correlationId,
          metadata: { routedPartnerIds: newPartnerIds },
        });
        await eventRepo.save(event);

        return savedLead;
      }

      return lead;
    });

    if (newPartnerIds.length > 0 || !alreadyRouted) {
      const payload: LeadRoutedEventPayload = {
        leadId: updatedLead.id,
        categoryId: updatedLead.categoryId,
        partnerIds: newPartnerIds,
        correlationId: updatedLead.correlationId,
      };
      this.eventEmitter.emit(LEAD_ROUTED_EVENT, payload);
    }

    if (statusBeforeRoute !== 'ROUTED' && updatedLead.status === 'ROUTED') {
      this.emitLeadStatusChanged(updatedLead, statusBeforeRoute, 'ROUTED');
    }

    return {
      lead: updatedLead,
      routedPartnerIds: newPartnerIds,
      totalRoutedCount: existingPartnerIds.size + newPartnerIds.length,
    };
  }

  private emitLeadStatusChanged(lead: Lead, fromState: LeadState, toState: LeadState): void {
    const payload: LeadStatusChangedEventPayload = {
      leadId: lead.id,
      customerId: lead.customerId,
      fromState,
      toState,
      correlationId: lead.correlationId,
    };
    this.eventEmitter.emit(LEAD_STATUS_CHANGED_EVENT, payload);
  }
}
