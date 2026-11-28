import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { BOOKING_TRANSITIONS } from '@localcrew/shared-constants';
import { BookingState } from '@localcrew/shared-types';
import { CatalogService } from '../catalog/catalog.service';
import {
  isArtistsExtraProfile,
  resolveArtistEquipmentIds,
} from '../catalog/artists-profile';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { ActivityActorType } from '../common/entities/activity-event.entity';
import {
  BOOKING_STATUS_CHANGED_EVENT,
  BookingStatusChangedEventPayload,
} from '../realtime/domain-events';
import { Partner } from '../partner/entities/partner.entity';
import {
  isInAppPaymentsEnabled,
} from '../finance/escrow.config';
import {
  MANDATE_PROVIDER,
  MandateProvider,
} from '../finance/providers/mandate-provider.interface';
import { Booking } from './entities/booking.entity';
import { BookingStatusEvent } from './entities/booking-status-event.entity';
import { WorkSession } from './entities/work-session.entity';
import { TimeAdjustment } from './entities/time-adjustment.entity';
import { BookingArrivalToken } from './entities/booking-arrival-token.entity';
import { PartnerCompletionProof } from './entities/partner-completion-proof.entity';
import { RecurringBookingPlan } from './entities/recurring-booking-plan.entity';
import { AvailabilityService } from '../availability/availability.service';
import {
  advanceOccurrence,
  appendCapacityLedger,
  occurrenceWindow,
  RecurringCadence,
  RecurringSchedulePayload,
} from './recurring-schedule';
import {
  AdjustWorkSessionDto,
  AssignStaffDto,
  CreateBookingDto,
  CreateRecurringPlanDto,
  RescheduleRecurringPlanDto,
  StartWorkSessionDto,
  StopWorkSessionDto,
  TransitionBookingDto,
  UploadCompletionProofDto,
  VerifyArrivalDto,
} from './dto/booking.dto';
import { BookingAssignment } from './entities/booking-assignment.entity';

export const HOME_SERVICE_CATEGORY_SLUGS = new Set([
  'electrical',
  'plumbing',
  'cleaning',
  'paint_artists',
  'photographers',
  'interior_designers',
]);

/**
 * While `ambulance_full_booking_lifecycle` is off (default), ambulance must not enter EN_ROUTE
 * from contact-first paths (Req 36.19 / Task 85). Env override: AMBULANCE_FULL_BOOKING_LIFECYCLE=1
 */
export function isAmbulanceFullBookingLifecycleEnabled(): boolean {
  return process.env.AMBULANCE_FULL_BOOKING_LIFECYCLE === '1';
}

/** Booking states from which a work session may be started (Req 18.2 / 18.3). */
export const WORK_SESSION_STARTABLE_STATES: ReadonlySet<BookingState> = new Set([
  'ARRIVED',
  'IN_PROGRESS',
]);

/** States eligible for arrival QR generation (can legally transition to ARRIVED). */
export const ARRIVAL_QR_ELIGIBLE_STATES: ReadonlySet<BookingState> = new Set([
  'ASSIGNED',
  'EN_ROUTE',
]);

/** Arrival QR token TTL (Req 18.7). */
export const ARRIVAL_TOKEN_TTL_MS = 15 * 60 * 1000;

/** SHA-256 hex digest of a raw arrival QR token (never store raw tokens). */
export function hashArrivalToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export interface ArrivalQrView {
  bookingId: string;
  qrToken: string;
  /** Shareable 3-digit code for verbal / booked-for-someone verification. */
  arrivalCode: string;
  expiresAt: Date;
  generatedAt: Date;
}

/** Cryptographically random 3-digit arrival code (000–999). */
export function generateArrivalCode(): string {
  return crypto.randomInt(0, 1000).toString().padStart(3, '0');
}

export function resolveArrivalVerifyMethod(
  input: VerifyArrivalDto,
): 'qr' | 'code' | 'manual_override' {
  if (input.method) {
    return input.method;
  }
  if (input.qrToken) {
    return 'qr';
  }
  throw new BadRequestException({
    code: 'ARRIVAL_METHOD_REQUIRED',
    message: 'Specify method: qr | code | manual_override',
    correlationId: crypto.randomUUID(),
  });
}

export interface BookingTransitionActor {
  actorId: string | null;
  actorType: ActivityActorType;
  source: string;
  idempotencyKey?: string;
}

/** Pure duration helper — floor of (endedAt - startedAt) in whole seconds. */
export function computeWorkSessionDurationSeconds(
  startedAt: Date,
  endedAt: Date,
): number {
  const ms = endedAt.getTime() - startedAt.getTime();
  if (ms < 0) {
    return 0;
  }
  return Math.floor(ms / 1000);
}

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

@Injectable()
export class BookingService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(BookingAssignment)
    private readonly assignmentRepository: Repository<BookingAssignment>,
    @InjectRepository(WorkSession)
    private readonly workSessionRepository: Repository<WorkSession>,
    @InjectRepository(BookingArrivalToken)
    private readonly arrivalTokenRepository: Repository<BookingArrivalToken>,
    @InjectRepository(PartnerCompletionProof)
    private readonly completionProofRepository: Repository<PartnerCompletionProof>,
    @InjectRepository(RecurringBookingPlan)
    private readonly recurringPlanRepository: Repository<RecurringBookingPlan>,
    private readonly dataSource: DataSource,
    private readonly catalogService: CatalogService,
    private readonly eventEmitter: EventEmitter2,
    private readonly availabilityService: AvailabilityService,
    @Optional()
    @Inject(MANDATE_PROVIDER)
    private readonly mandateProvider: MandateProvider | null = null,
  ) {}

  /**
   * Create a booking with frozen rate/term/identity snapshots and idempotency (Req 47.4, 52.1).
   */
  async createBooking(
    customerId: string,
    input: CreateBookingDto,
    idempotencyKey?: string,
  ): Promise<Booking> {
    const category = await this.catalogService.getCategory(input.categoryId);
    const policy = await this.catalogService.getCategoryPolicyVersion(category.id);

    if (idempotencyKey) {
      const existing = await this.bookingRepository.findOne({
        where: { idempotencyKey },
      });
      if (existing) {
        const samePayload =
          existing.customerId === customerId &&
          existing.partnerId === input.partnerId &&
          existing.categoryId === category.id &&
          (existing.leadId ?? null) === (input.leadId ?? null) &&
          existing.agreedRatePaise === String(input.agreedRatePaise) &&
          stableJson(existing.agreedTerms) === stableJson(input.agreedTerms) &&
          stableJson(existing.customerSnapshot) === stableJson(input.customerSnapshot) &&
          stableJson(existing.partnerSnapshot) === stableJson(input.partnerSnapshot);

        if (samePayload) {
          return existing;
        }

        throw new ConflictException({
          code: 'DUPLICATE_REQUEST',
          message: 'Idempotency-Key already used with a different booking payload',
          correlationId: crypto.randomUUID(),
        });
      }
    }

    const correlationId = crypto.randomUUID();
    const surge =
      input.surgeMultiplier !== undefined ? input.surgeMultiplier.toFixed(2) : '1.00';
    const equipmentIds = [...new Set((input.equipmentIds ?? []).filter(Boolean))];
    const agreedTerms: Record<string, unknown> = {
      ...input.agreedTerms,
      ...(equipmentIds.length > 0 ? { equipmentIds } : {}),
    };

    return this.dataSource.transaction(async (manager) => {
      const bookingRepo = manager.getRepository(Booking);
      const eventRepo = manager.getRepository(BookingStatusEvent);

      const booking = bookingRepo.create({
        customerId,
        partnerId: input.partnerId,
        categoryId: category.id,
        leadId: input.leadId ?? null,
        status: 'REQUESTED',
        agreedRatePaise: String(input.agreedRatePaise),
        agreedTerms,
        customerSnapshot: { ...input.customerSnapshot },
        partnerSnapshot: { ...input.partnerSnapshot },
        catalogVersion: policy.version,
        scheduledStart: input.scheduledStart ? new Date(input.scheduledStart) : null,
        scheduledEnd: input.scheduledEnd ? new Date(input.scheduledEnd) : null,
        completionProofUrls: [],
        idempotencyKey: idempotencyKey ?? null,
        correlationId,
        surgeMultiplier: surge,
      });

      const saved = await bookingRepo.save(booking);

      const initialEvent = eventRepo.create({
        bookingId: saved.id,
        fromState: null,
        toState: 'REQUESTED',
        actorId: customerId,
        actorType: 'customer',
        source: 'customer',
        idempotencyKey: idempotencyKey ?? null,
        correlationId: saved.correlationId,
      });
      await eventRepo.save(initialEvent);

      return saved;
    });
  }

  /** Partner-facing active / recent job statuses for the Jobs tab. */
  static readonly PARTNER_JOB_FEED_STATES: readonly BookingState[] = [
    'PARTNER_ACCEPTED',
    'CONFIRMED',
    'ASSIGNED',
    'EN_ROUTE',
    'ARRIVED',
    'IN_PROGRESS',
    'SERVICE_MARKED_COMPLETE',
    'CUSTOMER_CONFIRMED',
  ];

  /**
   * List bookings owned by the authenticated customer (newest first).
   */
  async listCustomerBookings(customerId: string): Promise<Booking[]> {
    return this.bookingRepository.find({
      where: { customerId },
      relations: { category: true, statusEvents: true },
      order: { updatedAt: 'DESC' },
      take: 50,
    });
  }

  /**
   * List bookings assigned to the authenticated partner (active job feed).
   */
  async listPartnerBookings(partnerUserId: string): Promise<Booking[]> {
    const partner = await this.partnerRepository.findOne({
      where: { userId: partnerUserId },
    });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }

    return this.bookingRepository.find({
      where: {
        partnerId: partner.id,
        status: In([...BookingService.PARTNER_JOB_FEED_STATES]),
      },
      relations: { category: true, workSessions: true },
      order: { updatedAt: 'DESC' },
      take: 50,
    });
  }

  /**
   * Fetch a booking by ID, enforcing customer/partner/admin access control.
   */
  async getBooking(
    bookingId: string,
    requester: { userId: string; role: 'customer' | 'partner' | 'admin' },
  ): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
      relations: { statusEvents: true, category: true, workSessions: true },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (requester.role === 'admin') {
      return booking;
    }

    if (requester.role === 'customer' && booking.customerId === requester.userId) {
      return booking;
    }

    if (requester.role === 'partner') {
      const partner = await this.partnerRepository.findOne({
        where: { userId: requester.userId },
      });
      if (partner && partner.id === booking.partnerId) {
        return booking;
      }
    }

    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'You do not have access to this booking',
      correlationId: booking.correlationId,
    });
  }

  /**
   * Assign workers to a booking. For multi-worker agents, preferred staff that
   * are already reserved fall back to other active workers under the same partner
   * (Req 11.3). Artists/troupe equipment is reserved atomically in the same call
   * (Req 38.3–38.4). Transitions CONFIRMED → ASSIGNED when applicable.
   */
  async assignStaff(
    bookingId: string,
    input: AssignStaffDto,
    actor: BookingTransitionActor,
  ): Promise<{ booking: Booking; assignments: BookingAssignment[] }> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
      relations: { assignments: true },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (!booking.scheduledStart || !booking.scheduledEnd) {
      throw new BadRequestException({
        code: 'SCHEDULE_REQUIRED',
        message: 'Booking must have scheduledStart and scheduledEnd to assign staff',
        correlationId: booking.correlationId,
      });
    }

    const preferredStaffIds = [...new Set((input.staffIds ?? []).filter(Boolean))];
    const quantity = input.quantity ?? (preferredStaffIds.length > 0 ? preferredStaffIds.length : 1);
    const equipmentIds = await this.resolveBookingEquipmentIds(booking, input.equipmentIds);

    const reservations = await this.availabilityService.reserveResources({
      partnerId: booking.partnerId,
      staffIds: preferredStaffIds,
      quantity,
      equipmentIds: equipmentIds.length > 0 ? equipmentIds : undefined,
      categoryId: booking.categoryId,
      startTime: booking.scheduledStart,
      endTime: booking.scheduledEnd,
      bookingId: booking.id,
      status: 'confirmed',
    });

    // Equipment rows share the same reservation list — only staff become BookingAssignment rows.
    const assignedStaffIds = [
      ...new Set(
        reservations
          .filter((r) => r.resourceType === 'staff')
          .map((r) => r.resourceId)
          .filter(Boolean),
      ),
    ];

    const assignments: BookingAssignment[] = [];
    for (const staffId of assignedStaffIds) {
      const existing = (booking.assignments ?? []).find((a) => a.staffId === staffId);
      if (existing) {
        assignments.push(existing);
        continue;
      }
      const created = await this.assignmentRepository.save(
        this.assignmentRepository.create({
          bookingId: booking.id,
          staffId,
        }),
      );
      assignments.push(created);
    }

    if (equipmentIds.length > 0) {
      booking.agreedTerms = {
        ...(booking.agreedTerms ?? {}),
        equipmentIds,
        reservedEquipmentIds: equipmentIds,
      };
      await this.bookingRepository.save(booking);
    }

    if (booking.status === 'CONFIRMED') {
      const updated = await this.transitionBooking(
        booking.id,
        { toState: 'ASSIGNED', reason: 'staff_assigned' },
        actor,
      );
      return { booking: updated, assignments };
    }

    return { booking, assignments };
  }

  /**
   * Resolve equipment resource IDs for a booking (artists Req 38.3).
   * Order: explicit assign input → agreedTerms.equipmentIds → listing instrumentsOrEquipment.
   */
  private async resolveBookingEquipmentIds(
    booking: Booking,
    explicitIds?: string[],
  ): Promise<string[]> {
    const fromInput = [...new Set((explicitIds ?? []).filter(Boolean))];
    if (fromInput.length > 0) return fromInput;

    const terms = (booking.agreedTerms ?? {}) as Record<string, unknown>;
    const fromTerms = Array.isArray(terms.equipmentIds)
      ? terms.equipmentIds.filter((id): id is string => typeof id === 'string')
      : [];
    if (fromTerms.length > 0) return [...new Set(fromTerms)];

    const category = await this.catalogService.getCategory(booking.categoryId);
    if (category.slug !== 'paint_artists') return [];

    const listingId =
      (typeof terms.listingId === 'string' && terms.listingId) ||
      (typeof booking.partnerSnapshot?.listingId === 'string'
        ? (booking.partnerSnapshot.listingId as string)
        : null);

    let equipmentKeys: string[] = [];
    if (Array.isArray(terms.equipmentKeys)) {
      equipmentKeys = terms.equipmentKeys.filter((k): k is string => typeof k === 'string');
    }

    if (listingId && equipmentKeys.length === 0) {
      const listing = await this.dataSource.getRepository(ServiceListing).findOne({
        where: { id: listingId, partnerId: booking.partnerId },
      });
      if (listing && isArtistsExtraProfile(listing.extraProfile)) {
        equipmentKeys = listing.extraProfile.instrumentsOrEquipment;
      }
    }

    return resolveArtistEquipmentIds({
      listingId,
      equipmentKeys,
    });
  }

  /**
   * Transition booking state enforcing BOOKING_TRANSITIONS, category EN_ROUTE rules (Req 10.6),
   * completion proof rules (Req 18.6), and writing booking_status_events in the same DB transaction (Req 10.4).
   */
  async transitionBooking(
    bookingId: string,
    input: TransitionBookingDto,
    actor: BookingTransitionActor,
  ): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
      relations: { category: true },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const fromState: BookingState = booking.status;
    const toState: BookingState = input.toState;
    const allowedTargets = BOOKING_TRANSITIONS[fromState] ?? [];

    if (!allowedTargets.includes(toState)) {
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Illegal booking transition from '${fromState}' to '${toState}'`,
        correlationId: booking.correlationId,
      });
    }

    // Req 10.6 / 36.19: EN_ROUTE not valid for home services; ambulance only when full lifecycle on
    if (toState === 'EN_ROUTE') {
      let categorySlug = booking.category?.slug;
      if (!categorySlug) {
        const category = await this.catalogService.getCategory(booking.categoryId);
        categorySlug = category.slug;
      }
      if (HOME_SERVICE_CATEGORY_SLUGS.has(categorySlug)) {
        throw new ConflictException({
          code: 'EN_ROUTE_NOT_APPLICABLE',
          message: `EN_ROUTE transition is rejected for home-service category '${categorySlug}'`,
          correlationId: booking.correlationId,
        });
      }
      if (categorySlug === 'ambulance' && !isAmbulanceFullBookingLifecycleEnabled()) {
        throw new ConflictException({
          code: 'EN_ROUTE_NOT_APPLICABLE',
          message:
            'EN_ROUTE is disabled for ambulance while ambulance_full_booking_lifecycle is off (contact-first)',
          correlationId: booking.correlationId,
        });
      }
    }

    // Req 18.7 / 18.8: ARRIVED requires QR arrival-verify — not a plain transition
    if (toState === 'ARRIVED') {
      throw new ConflictException({
        code: 'ARRIVAL_VERIFICATION_REQUIRED',
        message:
          'Transition to ARRIVED requires scanning a valid unexpired QR arrival token via arrival-verify',
        correlationId: booking.correlationId,
      });
    }

    // Req 18.6: SERVICE_MARKED_COMPLETE requires ≥1 partner_completion_proofs row
    if (toState === 'SERVICE_MARKED_COMPLETE') {
      const proofCount = await this.completionProofRepository.count({
        where: { bookingId },
      });
      if (proofCount < 1) {
        throw new ConflictException({
          code: 'COMPLETION_PROOF_REQUIRED',
          message:
            'SERVICE_MARKED_COMPLETE requires at least one partner_completion_proofs row for this booking',
          correlationId: booking.correlationId,
        });
      }
    }

    // Optional denormalized URL merge from transition payload (legacy / display aid)
    const mergedProofUrls =
      input.completionProofUrls && input.completionProofUrls.length > 0
        ? Array.from(new Set([...(booking.completionProofUrls ?? []), ...input.completionProofUrls]))
        : booking.completionProofUrls ?? [];

    const updated = await this.dataSource.transaction(async (manager) => {
      const bookingRepo = manager.getRepository(Booking);
      const eventRepo = manager.getRepository(BookingStatusEvent);

      booking.status = toState;
      booking.completionProofUrls = mergedProofUrls;

      if (toState === 'IN_PROGRESS' && !booking.actualStart) {
        booking.actualStart = new Date();
      }
      if (toState === 'SERVICE_MARKED_COMPLETE' && !booking.actualEnd) {
        booking.actualEnd = new Date();
      }

      const saved = await bookingRepo.save(booking);

      const statusEvent = eventRepo.create({
        bookingId: saved.id,
        fromState,
        toState,
        actorId: actor.actorId,
        actorType: actor.actorType,
        reason: input.reason ?? null,
        source: actor.source,
        idempotencyKey: actor.idempotencyKey ?? null,
        correlationId: saved.correlationId,
      });
      await eventRepo.save(statusEvent);

      return saved;
    });

    const payload: BookingStatusChangedEventPayload = {
      bookingId: updated.id,
      customerId: updated.customerId,
      partnerId: updated.partnerId,
      fromState,
      toState,
      correlationId: updated.correlationId,
    };
    this.eventEmitter.emit(BOOKING_STATUS_CHANGED_EVENT, payload);
    return updated;
  }

  /**
   * Start a work session timer (Req 18.2, 18.3).
   * - `manual`: partner presses start
   * - `auto_consent`: allowed only when the partner previously granted consent
   * When booking is ARRIVED, advances to IN_PROGRESS in the same transaction.
   */
  async startWorkSession(
    bookingId: string,
    input: StartWorkSessionDto,
    actor: BookingTransitionActor,
  ): Promise<WorkSession> {
    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (!WORK_SESSION_STARTABLE_STATES.has(booking.status)) {
      throw new ConflictException({
        code: 'WORK_SESSION_NOT_ALLOWED',
        message: `Work session cannot start while booking is in '${booking.status}'`,
        correlationId: booking.correlationId,
      });
    }

    if (input.trigger === 'auto_consent') {
      const partner = await this.partnerRepository.findOne({
        where: { id: booking.partnerId },
      });
      if (!partner?.consentAcceptedAt) {
        throw new ForbiddenException({
          code: 'CONSENT_REQUIRED',
          message:
            'Automatic work-session start requires the partner to have previously granted consent',
          correlationId: booking.correlationId,
        });
      }
    }

    const openSession = await this.workSessionRepository.findOne({
      where: { bookingId, endedAt: IsNull() },
    });
    if (openSession) {
      throw new ConflictException({
        code: 'WORK_SESSION_ALREADY_ACTIVE',
        message: 'An open work session already exists for this booking',
        correlationId: booking.correlationId,
        details: { workSessionId: openSession.id },
      });
    }

    const startedAt = new Date();
    const fromState: BookingState = booking.status;

    const savedSession = await this.dataSource.transaction(async (manager) => {
      const bookingRepo = manager.getRepository(Booking);
      const eventRepo = manager.getRepository(BookingStatusEvent);
      const sessionRepo = manager.getRepository(WorkSession);

      if (booking.status === 'ARRIVED') {
        booking.status = 'IN_PROGRESS';
        if (!booking.actualStart) {
          booking.actualStart = startedAt;
        }
        await bookingRepo.save(booking);

        await eventRepo.save(
          eventRepo.create({
            bookingId: booking.id,
            fromState,
            toState: 'IN_PROGRESS',
            actorId: actor.actorId,
            actorType: actor.actorType,
            reason: `work_session_start:${input.trigger}`,
            source: actor.source,
            idempotencyKey: actor.idempotencyKey ?? null,
            correlationId: booking.correlationId,
          }),
        );
      }

      const session = sessionRepo.create({
        bookingId: booking.id,
        startTrigger: input.trigger,
        startedAt,
        endedAt: null,
        durationSeconds: null,
      });
      return sessionRepo.save(session);
    });

    if (fromState === 'ARRIVED') {
      const payload: BookingStatusChangedEventPayload = {
        bookingId: booking.id,
        customerId: booking.customerId,
        partnerId: booking.partnerId,
        fromState,
        toState: 'IN_PROGRESS',
        correlationId: booking.correlationId,
      };
      this.eventEmitter.emit(BOOKING_STATUS_CHANGED_EVENT, payload);
    }

    return savedSession;
  }

  /**
   * Stop an open work session and persist duration_seconds = ended_at - started_at (Req 18.3).
   */
  async stopWorkSession(
    bookingId: string,
    sessionId: string,
    _input: StopWorkSessionDto = {},
  ): Promise<WorkSession> {
    const session = await this.workSessionRepository.findOne({
      where: { id: sessionId, bookingId },
    });
    if (!session) {
      throw new NotFoundException({
        code: 'WORK_SESSION_NOT_FOUND',
        message: `Work session '${sessionId}' not found for booking '${bookingId}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (session.endedAt) {
      throw new ConflictException({
        code: 'WORK_SESSION_ALREADY_STOPPED',
        message: 'Work session has already been stopped',
        correlationId: crypto.randomUUID(),
        details: { workSessionId: session.id },
      });
    }

    const endedAt = new Date();
    session.endedAt = endedAt;
    session.durationSeconds = computeWorkSessionDurationSeconds(session.startedAt, endedAt);
    return this.workSessionRepository.save(session);
  }

  /**
   * Supervisor correction of recorded duration with mandatory reason (Req 18.4).
   * Original duration is preserved on the immutable time_adjustments row.
   */
  async adjustWorkSessionDuration(
    bookingId: string,
    sessionId: string,
    input: AdjustWorkSessionDto,
    adjustedBy: string,
  ): Promise<{ session: WorkSession; adjustment: TimeAdjustment }> {
    const reason = input.reason?.trim();
    if (!reason) {
      throw new BadRequestException({
        code: 'REASON_REQUIRED',
        message: 'A reason is required for time adjustments',
        correlationId: crypto.randomUUID(),
      });
    }

    const session = await this.workSessionRepository.findOne({
      where: { id: sessionId, bookingId },
    });
    if (!session) {
      throw new NotFoundException({
        code: 'WORK_SESSION_NOT_FOUND',
        message: `Work session '${sessionId}' not found for booking '${bookingId}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (session.durationSeconds == null || !session.endedAt) {
      throw new ConflictException({
        code: 'WORK_SESSION_NOT_STOPPED',
        message: 'Only stopped work sessions with a recorded duration can be adjusted',
        correlationId: crypto.randomUUID(),
      });
    }

    const oldDurationSeconds = session.durationSeconds;

    return this.dataSource.transaction(async (manager) => {
      const sessionRepo = manager.getRepository(WorkSession);
      const adjustmentRepo = manager.getRepository(TimeAdjustment);

      session.durationSeconds = input.newDurationSeconds;
      const savedSession = await sessionRepo.save(session);

      const adjustment = await adjustmentRepo.save(
        adjustmentRepo.create({
          workSessionId: savedSession.id,
          adjustedBy,
          oldDurationSeconds,
          newDurationSeconds: input.newDurationSeconds,
          reason,
        }),
      );

      return { session: savedSession, adjustment };
    });
  }

  /**
   * Generate a one-time arrival QR token + 3-digit shareable code (Req 18.7).
   * Stores only SHA-256 hashes; returns raw values for customer display / sharing.
   */
  async generateArrivalQr(
    bookingId: string,
    now: Date = new Date(),
  ): Promise<ArrivalQrView> {
    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (!ARRIVAL_QR_ELIGIBLE_STATES.has(booking.status)) {
      throw new ConflictException({
        code: 'ARRIVAL_QR_NOT_ALLOWED',
        message: `Arrival QR cannot be generated while booking is in '${booking.status}'`,
        correlationId: booking.correlationId,
      });
    }

    const rawToken = crypto.randomUUID();
    const tokenHash = hashArrivalToken(rawToken);
    const arrivalCode = generateArrivalCode();
    const codeHash = hashArrivalToken(arrivalCode);
    const generatedAt = now;
    const expiresAt = new Date(now.getTime() + ARRIVAL_TOKEN_TTL_MS);

    const existing = await this.arrivalTokenRepository.findOne({
      where: { bookingId },
    });

    if (existing?.usedAt) {
      throw new ConflictException({
        code: 'ARRIVAL_TOKEN_ALREADY_USED',
        message: 'Arrival token for this booking has already been consumed',
        correlationId: booking.correlationId,
      });
    }

    if (existing) {
      existing.tokenHash = tokenHash;
      existing.codeHash = codeHash;
      existing.generatedAt = generatedAt;
      existing.expiresAt = expiresAt;
      existing.usedAt = null;
      await this.arrivalTokenRepository.save(existing);
    } else {
      await this.arrivalTokenRepository.save(
        this.arrivalTokenRepository.create({
          bookingId,
          tokenHash,
          codeHash,
          generatedAt,
          expiresAt,
          usedAt: null,
        }),
      );
    }

    return {
      bookingId,
      qrToken: rawToken,
      arrivalCode,
      expiresAt,
      generatedAt,
    };
  }

  /**
   * Verify arrival via QR scan, 3-digit code, or manual identity override (Req 18.7, 18.8).
   * Rejects reuse and expiry; consumes the challenge atomically with the state transition.
   */
  async verifyArrival(
    bookingId: string,
    input: VerifyArrivalDto,
    actor: BookingTransitionActor,
    now: Date = new Date(),
  ): Promise<Booking> {
    const method = resolveArrivalVerifyMethod(input);

    if (method === 'qr' && !input.qrToken) {
      throw new BadRequestException({
        code: 'ARRIVAL_QR_TOKEN_REQUIRED',
        message: 'qrToken is required for QR arrival verification',
        correlationId: crypto.randomUUID(),
      });
    }
    if (method === 'code' && !input.arrivalCode) {
      throw new BadRequestException({
        code: 'ARRIVAL_CODE_REQUIRED',
        message: 'arrivalCode is required for 3-digit arrival verification',
        correlationId: crypto.randomUUID(),
      });
    }
    if (method === 'manual_override') {
      if (input.confirmedIdentity !== true) {
        throw new BadRequestException({
          code: 'ARRIVAL_IDENTITY_CONFIRMATION_REQUIRED',
          message: 'confirmedIdentity must be true for manual override',
          correlationId: crypto.randomUUID(),
        });
      }
      if (!input.overrideReason?.trim()) {
        throw new BadRequestException({
          code: 'ARRIVAL_OVERRIDE_REASON_REQUIRED',
          message: 'overrideReason is required for manual override',
          correlationId: crypto.randomUUID(),
        });
      }
    }

    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    const fromState: BookingState = booking.status;
    const allowedTargets = BOOKING_TRANSITIONS[fromState] ?? [];
    if (!allowedTargets.includes('ARRIVED')) {
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Illegal booking transition from '${fromState}' to 'ARRIVED'`,
        correlationId: booking.correlationId,
      });
    }

    const eventReason =
      method === 'qr'
        ? 'arrival_qr_verified'
        : method === 'code'
          ? 'arrival_code_verified'
          : `arrival_manual_override:${input.overrideReason!.trim()}`;

    const updated = await this.dataSource.transaction(async (manager) => {
      const tokenRepo = manager.getRepository(BookingArrivalToken);
      const bookingRepo = manager.getRepository(Booking);
      const eventRepo = manager.getRepository(BookingStatusEvent);

      // Lock the token row to prevent concurrent double-consume
      let qb = tokenRepo
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .where('t.booking_id = :bookingId', { bookingId });

      if (method === 'qr') {
        qb = qb.andWhere('t.token_hash = :tokenHash', {
          tokenHash: hashArrivalToken(input.qrToken!),
        });
      }

      const token = await qb.getOne();

      if (!token) {
        throw new ConflictException({
          code: 'ARRIVAL_TOKEN_INVALID',
          message:
            method === 'qr'
              ? 'Arrival token is invalid for this booking'
              : 'No active arrival challenge found for this booking',
          correlationId: booking.correlationId,
        });
      }

      if (method === 'code') {
        const expected = token.codeHash;
        const provided = hashArrivalToken(input.arrivalCode!);
        if (!expected || expected !== provided) {
          throw new ConflictException({
            code: 'ARRIVAL_CODE_INVALID',
            message: 'Arrival code is invalid for this booking',
            correlationId: booking.correlationId,
          });
        }
      }

      if (token.usedAt) {
        throw new ConflictException({
          code: 'ARRIVAL_TOKEN_ALREADY_USED',
          message: 'Arrival token has already been used',
          correlationId: booking.correlationId,
        });
      }

      if (token.expiresAt.getTime() < now.getTime()) {
        throw new ConflictException({
          code: 'ARRIVAL_TOKEN_EXPIRED',
          message: 'Arrival token has expired',
          correlationId: booking.correlationId,
          details: { expiresAt: token.expiresAt.toISOString() },
        });
      }

      token.usedAt = now;
      await tokenRepo.save(token);

      booking.status = 'ARRIVED';
      const saved = await bookingRepo.save(booking);

      await eventRepo.save(
        eventRepo.create({
          bookingId: saved.id,
          fromState,
          toState: 'ARRIVED',
          actorId: actor.actorId,
          actorType: actor.actorType,
          reason: eventReason,
          source: actor.source,
          idempotencyKey: actor.idempotencyKey ?? null,
          correlationId: saved.correlationId,
        }),
      );

      return saved;
    });

    this.eventEmitter.emit(BOOKING_STATUS_CHANGED_EVENT, {
      bookingId: updated.id,
      customerId: updated.customerId,
      partnerId: updated.partnerId,
      fromState,
      toState: 'ARRIVED',
      correlationId: updated.correlationId,
    } satisfies BookingStatusChangedEventPayload);

    return updated;
  }

  /**
   * Record a completion proof photo for a booking (Req 18.6).
   * Binary upload is handled by UploadModule (Phase 5); this persists the URL + storage key.
   */
  async addCompletionProof(
    bookingId: string,
    input: UploadCompletionProofDto,
  ): Promise<PartnerCompletionProof> {
    const imageUrl = input.imageUrl?.trim();
    const storageKey = input.storageKey?.trim();
    if (!imageUrl || !storageKey) {
      throw new BadRequestException({
        code: 'INVALID_EVIDENCE',
        message: 'imageUrl and storageKey are required',
        correlationId: crypto.randomUUID(),
      });
    }

    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: `Booking '${bookingId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (booking.status !== 'IN_PROGRESS' && booking.status !== 'SERVICE_MARKED_COMPLETE') {
      throw new ConflictException({
        code: 'COMPLETION_PROOF_NOT_ALLOWED',
        message: `Completion proof cannot be uploaded while booking is in '${booking.status}'`,
        correlationId: booking.correlationId,
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const proofRepo = manager.getRepository(PartnerCompletionProof);
      const bookingRepo = manager.getRepository(Booking);

      const proof = await proofRepo.save(
        proofRepo.create({
          bookingId: booking.id,
          partnerId: booking.partnerId,
          imageUrl,
          storageKey,
        }),
      );

      const urls = Array.from(new Set([...(booking.completionProofUrls ?? []), imageUrl]));
      booking.completionProofUrls = urls;
      await bookingRepo.save(booking);

      return proof;
    });
  }

  /**
   * Create a recurring booking plan (Req 34.3, 59.1, 59.2).
   * Holds capacity for the first next_occurrence when staffIds are provided.
   * When in-app payments are enabled, registers a UPI e-Mandate and stores mandate_id (Req 40.6).
   */
  async createRecurringPlan(
    customerId: string,
    input: CreateRecurringPlanDto,
    now: Date = new Date(),
  ): Promise<RecurringBookingPlan> {
    const category = await this.catalogService.getCategory(input.categoryId);
    const schedule = { ...(input.schedule as RecurringSchedulePayload) };
    const startAt = schedule.startAt ? new Date(schedule.startAt) : now;
    if (Number.isNaN(startAt.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_SCHEDULE',
        message: 'schedule.startAt must be a valid ISO-8601 timestamp',
        correlationId: crypto.randomUUID(),
      });
    }

    let plan = this.recurringPlanRepository.create({
      customerId,
      partnerId: input.partnerId,
      categoryId: category.id,
      cadence: input.cadence,
      schedule,
      nextOccurrence: startAt,
      status: 'active',
      crewContinuityRequired: input.crewContinuityRequired ?? false,
      mandateId: null,
    });
    plan = await this.recurringPlanRepository.save(plan);
    plan.schedule = await this.holdPlanCapacity(plan, startAt, 'create');
    plan = await this.recurringPlanRepository.save(plan);

    if (isInAppPaymentsEnabled() && this.mandateProvider) {
      const maxAmountPaise =
        typeof schedule.agreedRatePaise === 'number'
          ? schedule.agreedRatePaise
          : null;
      const registered = await this.mandateProvider.register({
        customerId,
        planId: plan.id,
        partnerId: plan.partnerId,
        cadence: plan.cadence,
        maxAmountPaise,
      });
      plan.mandateId = registered.mandateId;
      plan = await this.recurringPlanRepository.save(plan);
    }

    return plan;
  }

  /** Skip the next occurrence: restore capacity, advance next_occurrence, re-hold (Req 59.1). */
  async skipRecurringPlan(
    planId: string,
    now: Date = new Date(),
  ): Promise<RecurringBookingPlan> {
    const plan = await this.requireActiveOrPausedPlan(planId);
    if (plan.status !== 'active') {
      throw new ConflictException({
        code: 'PLAN_NOT_ACTIVE',
        message: 'Only active plans can skip an occurrence',
        correlationId: crypto.randomUUID(),
      });
    }

    const current = plan.nextOccurrence ?? now;
    plan.schedule = await this.restorePlanCapacity(plan, 'skip');
    const advanced = advanceOccurrence(plan.cadence as RecurringCadence, current);
    plan.nextOccurrence = advanced;
    plan.schedule = await this.holdPlanCapacity(plan, advanced, 'skip_rehold');
    return this.recurringPlanRepository.save(plan);
  }

  /** Pause plan and restore held capacity (Req 59.1). */
  async pauseRecurringPlan(planId: string): Promise<RecurringBookingPlan> {
    const plan = await this.requireActiveOrPausedPlan(planId);
    if (plan.status === 'paused') {
      return plan;
    }
    if (plan.status !== 'active') {
      throw new ConflictException({
        code: 'PLAN_NOT_ACTIVE',
        message: 'Only active plans can be paused',
        correlationId: crypto.randomUUID(),
      });
    }

    plan.schedule = await this.restorePlanCapacity(plan, 'pause');
    plan.status = 'paused';
    return this.recurringPlanRepository.save(plan);
  }

  /** Reschedule next occurrence and adjust capacity holds (Req 59.1). */
  async rescheduleRecurringPlan(
    planId: string,
    input: RescheduleRecurringPlanDto,
  ): Promise<RecurringBookingPlan> {
    const plan = await this.requireActiveOrPausedPlan(planId);
    const next = new Date(input.nextOccurrence);
    if (Number.isNaN(next.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_SCHEDULE',
        message: 'nextOccurrence must be a valid ISO-8601 timestamp',
        correlationId: crypto.randomUUID(),
      });
    }

    plan.schedule = await this.restorePlanCapacity(plan, 'reschedule');
    plan.nextOccurrence = next;
    if (plan.status === 'paused') {
      plan.status = 'active';
    }
    plan.schedule = await this.holdPlanCapacity(plan, next, 'reschedule');
    return this.recurringPlanRepository.save(plan);
  }

  /**
   * Daily scheduler tick: for each active plan due at/before `now`, create a booking
   * and advance next_occurrence (Req 34.3).
   */
  async processDueRecurringPlans(now: Date = new Date()): Promise<Booking[]> {
    const duePlans = await this.recurringPlanRepository
      .createQueryBuilder('p')
      .where('p.status = :status', { status: 'active' })
      .andWhere('p.next_occurrence IS NOT NULL')
      .andWhere('p.next_occurrence <= :now', { now })
      .orderBy('p.next_occurrence', 'ASC')
      .getMany();

    const created: Booking[] = [];
    for (const plan of duePlans) {
      const booking = await this.materializeOccurrence(plan, now);
      created.push(booking);
    }
    return created;
  }

  private async requireActiveOrPausedPlan(planId: string): Promise<RecurringBookingPlan> {
    const plan = await this.recurringPlanRepository.findOne({ where: { id: planId } });
    if (!plan) {
      throw new NotFoundException({
        code: 'RECURRING_PLAN_NOT_FOUND',
        message: `Recurring plan '${planId}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }
    if (plan.status === 'cancelled') {
      throw new ConflictException({
        code: 'PLAN_CANCELLED',
        message: 'Cancelled recurring plans cannot be mutated',
        correlationId: crypto.randomUUID(),
      });
    }
    return plan;
  }

  private async materializeOccurrence(
    plan: RecurringBookingPlan,
    now: Date,
  ): Promise<Booking> {
    const schedule = { ...(plan.schedule as RecurringSchedulePayload) };
    const occurrenceStart = plan.nextOccurrence ?? now;
    const durationMinutes =
      typeof schedule.durationMinutes === 'number' ? schedule.durationMinutes : 60;
    const { startTime, endTime } = occurrenceWindow(occurrenceStart, durationMinutes);
    const rate =
      typeof schedule.agreedRatePaise === 'number' ? schedule.agreedRatePaise : 0;

    const agreedTerms: Record<string, unknown> = {
      ...(schedule.agreedTerms ?? {}),
      recurringPlanId: plan.id,
      cadence: plan.cadence,
    };
    if (plan.crewContinuityRequired && Array.isArray(schedule.staffIds)) {
      agreedTerms.preferredStaffIds = schedule.staffIds;
      agreedTerms.crewContinuityRequired = true;
    }

    // Capacity for this occurrence is consumed by the booking; restore plan hold first
    plan.schedule = await this.restorePlanCapacity(plan, 'materialize');

    const booking = await this.createBooking(plan.customerId, {
      partnerId: plan.partnerId,
      categoryId: plan.categoryId,
      agreedRatePaise: rate > 0 ? rate : 1,
      agreedTerms,
      customerSnapshot: { ...(schedule.customerSnapshot ?? {}) },
      partnerSnapshot: { ...(schedule.partnerSnapshot ?? {}) },
      scheduledStart: startTime.toISOString(),
      scheduledEnd: endTime.toISOString(),
    });

    const advanced = advanceOccurrence(plan.cadence as RecurringCadence, occurrenceStart);
    plan.nextOccurrence = advanced;
    plan.schedule = await this.holdPlanCapacity(plan, advanced, 'next_hold');
    await this.recurringPlanRepository.save(plan);

    return booking;
  }

  private async holdPlanCapacity(
    plan: RecurringBookingPlan,
    occurrence: Date,
    reason: string,
  ): Promise<RecurringSchedulePayload> {
    let schedule = { ...(plan.schedule as RecurringSchedulePayload) };
    const staffIds = Array.isArray(schedule.staffIds)
      ? schedule.staffIds.filter((id): id is string => typeof id === 'string')
      : [];
    const durationMinutes =
      typeof schedule.durationMinutes === 'number' ? schedule.durationMinutes : 60;

    const equipmentIds = Array.isArray(schedule.equipmentIds)
      ? schedule.equipmentIds.filter((id): id is string => typeof id === 'string')
      : [];

    if (staffIds.length > 0 || equipmentIds.length > 0) {
      const { startTime, endTime } = occurrenceWindow(occurrence, durationMinutes);
      // Prefer schedule.staffIds but fall back to other active workers on the plan partner.
      // Equipment IDs (artists) are reserved in the same atomic transaction (Req 38.3).
      // Avoid partnerId when staff list is empty — otherwise AvailabilityService would still pick staff.
      const reservations = await this.availabilityService.reserveResources({
        partnerId: staffIds.length > 0 ? plan.partnerId : undefined,
        staffIds: staffIds.length > 0 ? staffIds : undefined,
        quantity: staffIds.length > 0 ? staffIds.length : undefined,
        equipmentIds: equipmentIds.length > 0 ? equipmentIds : undefined,
        categoryId: plan.categoryId,
        startTime,
        endTime,
        status: 'held',
        // Hold until shortly after the occurrence starts
        expiresAt: new Date(startTime.getTime() + 24 * 60 * 60 * 1000),
      });
      schedule.reservationIds = reservations.map((r) => r.id);
    } else {
      schedule.reservationIds = [];
    }

    schedule = appendCapacityLedger(schedule, 'hold', reason);
    return schedule;
  }

  private async restorePlanCapacity(
    plan: RecurringBookingPlan,
    reason: string,
  ): Promise<RecurringSchedulePayload> {
    let schedule = { ...(plan.schedule as RecurringSchedulePayload) };
    const reservationIds = Array.isArray(schedule.reservationIds)
      ? schedule.reservationIds
      : [];

    if (reservationIds.length > 0) {
      await this.availabilityService.releaseReservationsByIds(reservationIds);
    }

    schedule.reservationIds = [];
    schedule = appendCapacityLedger(schedule, 'restore', reason);
    return schedule;
  }
}
