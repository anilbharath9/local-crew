import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lead } from '../lead/entities/lead.entity';
import { LeadRouting } from '../lead/entities/lead-routing.entity';
import { Booking } from '../booking/entities/booking.entity';
import { Partner } from '../partner/entities/partner.entity';
import { ChatRoom } from './entities/chat-room.entity';
import { ChatMessage } from './entities/chat-message.entity';
import {
  CHAT_MESSAGE_CREATED_EVENT,
  ChatRoomType,
  ChatSenderRole,
  getStaticQuickReplyTemplates,
  isBookingChatEligible,
  isLeadChatEligible,
  SupportQuickReplyAudience,
  TERMINAL_BOOKING_STATES,
  TERMINAL_LEAD_STATES,
} from './chat.constants';
import { OpenChatRoomDto } from './dto/open-chat-room.dto';
import {
  ChatMessagePageDto,
  toChatMessageDto,
  toChatRoomDto,
} from './chat.presenter';
import type { LeadState } from '@localcrew/shared-types';
import type { BookingState } from '@localcrew/shared-types';

export interface ChatActor {
  userId: string;
  role: 'customer' | 'partner' | 'admin';
}

export interface ChatMessageCreatedPayload {
  roomId: string;
  message: ReturnType<typeof toChatMessageDto>;
  customerId: string | null;
  partnerUserId: string;
  roomType: ChatRoomType;
  requesterUserId: string | null;
  assignedAgentUserId: string | null;
  queueStatus: string | null;
}

export interface SendMessageInput {
  bodyText?: string;
  imageUrl?: string;
  imageStorageKey?: string;
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatRoom)
    private readonly roomRepository: Repository<ChatRoom>,
    @InjectRepository(ChatMessage)
    private readonly messageRepository: Repository<ChatMessage>,
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    @InjectRepository(LeadRouting)
    private readonly leadRoutingRepository: Repository<LeadRouting>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getOrCreateRoom(actor: ChatActor, input: OpenChatRoomDto) {
    if (input.support === true || input.roomType === 'support') {
      return this.openSupportRoom(actor, { subject: input.subject });
    }

    if (!input.leadId && !input.bookingId) {
      throw new BadRequestException({
        code: 'CHAT_SCOPE_REQUIRED',
        message: 'Provide leadId or bookingId to open a chat room',
      });
    }
    if (input.leadId && input.bookingId) {
      throw new BadRequestException({
        code: 'CHAT_SCOPE_AMBIGUOUS',
        message: 'Provide only one of leadId or bookingId',
      });
    }

    if (input.bookingId) {
      return this.getOrCreateBookingRoom(actor, input.bookingId);
    }

    return this.getOrCreateLeadRoom(actor, input.leadId!, input.partnerId);
  }

  async sendMessage(actor: ChatActor, roomId: string, input: SendMessageInput) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException({
        code: 'CHAT_ROOM_NOT_FOUND',
        message: 'Chat room not found',
      });
    }

    await this.assertRoomParticipant(actor, room);

    if (room.status !== 'active') {
      throw new BadRequestException({
        code: 'CHAT_ROOM_DISABLED',
        message: 'This chat room is disabled',
      });
    }

    this.validateMessageContent(input);

    const senderRole = await this.resolveSenderRole(actor, room);
    const message = this.messageRepository.create({
      roomId: room.id,
      senderUserId: actor.userId,
      senderRole,
      bodyText: input.bodyText?.trim() || null,
      imageUrl: input.imageUrl ?? null,
      imageStorageKey: input.imageStorageKey ?? null,
    });

    const saved = await this.messageRepository.save(message);
    const withSender = await this.messageRepository.findOne({
      where: { id: saved.id },
      relations: { senderUser: true },
    });

    const dto = toChatMessageDto(withSender ?? saved);
    let partnerUserId = '';
    if (room.partnerId) {
      const partner = await this.partnerRepository.findOne({ where: { id: room.partnerId } });
      partnerUserId = partner?.userId ?? '';
    }

    const payload: ChatMessageCreatedPayload = {
      roomId: room.id,
      message: dto,
      customerId: room.customerId ?? null,
      partnerUserId,
      roomType: room.roomType,
      requesterUserId: room.requesterUserId ?? null,
      assignedAgentUserId: room.assignedAgentUserId ?? null,
      queueStatus: room.queueStatus ?? null,
    };
    this.eventEmitter.emit(CHAT_MESSAGE_CREATED_EVENT, payload);

    return dto;
  }

  async openSupportRoom(actor: ChatActor, input: { subject?: string }) {
    if (actor.role === 'admin') {
      throw new BadRequestException({
        code: 'SUPPORT_REQUESTER_ONLY',
        message: 'Support rooms must be opened by a customer or partner',
      });
    }

    const existing = await this.roomRepository.findOne({
      where: {
        roomType: 'support',
        requesterUserId: actor.userId,
        status: 'active',
      },
    });
    if (existing) {
      if (input.subject?.trim() && !existing.caseSubject) {
        existing.caseSubject = input.subject.trim();
        await this.roomRepository.save(existing);
      }
      return toChatRoomDto(existing);
    }

    const subject = input.subject?.trim() || null;
    const room = this.roomRepository.create({
      roomType: 'support',
      leadId: null,
      bookingId: null,
      customerId: actor.role === 'customer' ? actor.userId : null,
      partnerId: null,
      requesterUserId: actor.userId,
      assignedAgentUserId: null,
      queueStatus: 'queued',
      caseSubject: subject,
      status: 'active',
    });

    const saved = await this.roomRepository.save(room);
    return toChatRoomDto(saved);
  }

  async listSupportCasesForUser(userId: string) {
    const rooms = await this.roomRepository.find({
      where: { roomType: 'support', requesterUserId: userId },
      order: { createdAt: 'DESC' },
    });
    return rooms.map((room) => toChatRoomDto(room));
  }

  async listSupportQueue() {
    const rooms = await this.roomRepository
      .createQueryBuilder('room')
      .where('room.room_type = :roomType', { roomType: 'support' })
      .andWhere('room.queue_status IN (:...statuses)', { statuses: ['queued', 'assigned'] })
      .orderBy('room.created_at', 'ASC')
      .getMany();
    return rooms.map((room) => toChatRoomDto(room));
  }

  async claimSupportCase(agentUserId: string, roomId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room || room.roomType !== 'support') {
      throw new NotFoundException({
        code: 'SUPPORT_CASE_NOT_FOUND',
        message: 'Support case not found',
      });
    }
    if (room.queueStatus === 'resolved' || room.status !== 'active') {
      throw new BadRequestException({
        code: 'SUPPORT_CASE_CLOSED',
        message: 'This support case is already resolved or closed',
      });
    }
    if (room.assignedAgentUserId && room.assignedAgentUserId !== agentUserId) {
      throw new BadRequestException({
        code: 'SUPPORT_CASE_CLAIMED',
        message: 'This support case is already assigned to another agent',
      });
    }

    room.assignedAgentUserId = agentUserId;
    room.queueStatus = 'assigned';
    const saved = await this.roomRepository.save(room);
    return toChatRoomDto(saved);
  }

  async resolveSupportCase(agentUserId: string, roomId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room || room.roomType !== 'support') {
      throw new NotFoundException({
        code: 'SUPPORT_CASE_NOT_FOUND',
        message: 'Support case not found',
      });
    }
    if (room.queueStatus === 'resolved') {
      return toChatRoomDto(room);
    }

    room.queueStatus = 'resolved';
    room.status = 'disabled';
    room.disabledAt = new Date();
    if (!room.assignedAgentUserId) {
      room.assignedAgentUserId = agentUserId;
    }
    const saved = await this.roomRepository.save(room);
    return toChatRoomDto(saved);
  }

  getQuickReplyTemplates(audience: SupportQuickReplyAudience) {
    return { templates: getStaticQuickReplyTemplates(audience) };
  }

  getWhatsAppEscalationLink() {
    const raw = process.env.SUPPORT_WHATSAPP_E164?.trim() || '919999999999';
    const digits = raw.replace(/\D/g, '');
    const phoneE164 = raw.startsWith('+') ? raw : `+${digits}`;
    const text = encodeURIComponent('Hi, I need help with Local Crew support.');
    return {
      deepLink: `https://wa.me/${digits}?text=${text}`,
      phoneE164,
    };
  }

  async getRoomMessages(
    actor: ChatActor,
    roomId: string,
    cursor?: string,
    limit = 30,
  ): Promise<ChatMessagePageDto> {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException({
        code: 'CHAT_ROOM_NOT_FOUND',
        message: 'Chat room not found',
      });
    }

    await this.assertRoomParticipant(actor, room);

    const pageSize = Math.min(Math.max(limit, 1), 100);

    const qb = this.messageRepository
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.senderUser', 'senderUser')
      .where('message.room_id = :roomId', { roomId })
      .orderBy('message.created_at', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(pageSize + 1);

    if (cursor) {
      const decoded = this.decodeCursor(cursor);
      if (!decoded) {
        throw new BadRequestException({
          code: 'CHAT_INVALID_CURSOR',
          message: 'Invalid messages cursor',
        });
      }
      qb.andWhere(
        '(message.created_at < :createdAt OR (message.created_at = :createdAt AND message.id < :id))',
        decoded,
      );
    }

    const rows = await qb.getMany();
    const hasMore = rows.length > pageSize;
    const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
    const items = pageRows.map((row) => toChatMessageDto(row)).reverse();

    const tail = pageRows.at(-1);
    const nextCursor = hasMore && tail ? this.encodeCursor(tail) : null;

    return { items, nextCursor };
  }

  async getRoomById(actor: ChatActor, roomId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException({
        code: 'CHAT_ROOM_NOT_FOUND',
        message: 'Chat room not found',
      });
    }
    await this.assertRoomParticipant(actor, room);
    return toChatRoomDto(room);
  }

  async disableRoomByLeadId(leadId: string): Promise<void> {
    await this.disableRoom({ leadId, roomType: 'lead' });
  }

  async disableRoomByBookingId(bookingId: string): Promise<void> {
    await this.disableRoom({ bookingId, roomType: 'booking' });
  }

  async disableRoomOnLeadStatus(leadId: string, toState: LeadState): Promise<void> {
    if (!(TERMINAL_LEAD_STATES as readonly string[]).includes(toState)) {
      return;
    }
    await this.disableRoomByLeadId(leadId);
  }

  async disableRoomOnBookingStatus(bookingId: string, toState: BookingState): Promise<void> {
    if (!(TERMINAL_BOOKING_STATES as readonly string[]).includes(toState)) {
      return;
    }
    await this.disableRoomByBookingId(bookingId);
  }

  async resolveRoomForJoin(
    actor: ChatActor,
    input: {
      roomId?: string;
      leadId?: string;
      bookingId?: string;
      partnerId?: string;
      support?: boolean;
    },
  ) {
    if (input.roomId) {
      return this.getRoomById(actor, input.roomId);
    }
    if (input.support) {
      return this.openSupportRoom(actor, {});
    }
    const opened = await this.getOrCreateRoom(actor, {
      leadId: input.leadId,
      bookingId: input.bookingId,
      partnerId: input.partnerId,
    });
    return opened;
  }

  private async getOrCreateLeadRoom(actor: ChatActor, leadId: string, partnerId?: string) {
    const existing = await this.roomRepository.findOne({
      where: { roomType: 'lead', leadId },
    });
    if (existing) {
      await this.assertRoomParticipant(actor, existing);
      return toChatRoomDto(existing);
    }

    const lead = await this.leadRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundException({ code: 'LEAD_NOT_FOUND', message: 'Lead not found' });
    }

    if (!isLeadChatEligible(lead.status)) {
      throw new BadRequestException({
        code: 'CHAT_LEAD_NOT_AVAILABLE',
        message: 'Chat is available after the lead is routed and before it reaches a terminal state',
      });
    }

    const resolvedPartnerId = await this.resolveLeadPartnerId(actor, lead, partnerId);

    const room = this.roomRepository.create({
      roomType: 'lead',
      leadId: lead.id,
      bookingId: null,
      customerId: lead.customerId,
      partnerId: resolvedPartnerId,
      status: 'active',
    });

    const saved = await this.roomRepository.save(room);
    await this.assertRoomParticipant(actor, saved);
    return toChatRoomDto(saved);
  }

  private async getOrCreateBookingRoom(actor: ChatActor, bookingId: string) {
    const existing = await this.roomRepository.findOne({
      where: { roomType: 'booking', bookingId },
    });
    if (existing) {
      await this.assertRoomParticipant(actor, existing);
      return toChatRoomDto(existing);
    }

    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
    }

    if (!isBookingChatEligible(booking.status)) {
      throw new BadRequestException({
        code: 'CHAT_BOOKING_NOT_AVAILABLE',
        message: 'Chat is unavailable for bookings in a terminal state',
      });
    }

    const room = this.roomRepository.create({
      roomType: 'booking',
      leadId: null,
      bookingId: booking.id,
      customerId: booking.customerId,
      partnerId: booking.partnerId,
      status: 'active',
    });

    const saved = await this.roomRepository.save(room);
    await this.assertRoomParticipant(actor, saved);
    return toChatRoomDto(saved);
  }

  private async resolveLeadPartnerId(
    actor: ChatActor,
    lead: Lead,
    requestedPartnerId?: string,
  ): Promise<string> {
    const routings = await this.leadRoutingRepository.find({ where: { leadId: lead.id } });
    const routedPartnerIds = routings.map((r) => r.partnerId);

    if (routedPartnerIds.length === 0) {
      throw new BadRequestException({
        code: 'CHAT_LEAD_NOT_ROUTED',
        message: 'Chat is available only after the lead is routed to a partner',
      });
    }

    if (actor.role === 'partner') {
      const partner = await this.partnerRepository.findOne({ where: { userId: actor.userId } });
      if (!partner || !routedPartnerIds.includes(partner.id)) {
        throw new ForbiddenException({
          code: 'CHAT_NOT_PARTICIPANT',
          message: 'You are not routed to this lead',
        });
      }
      if (requestedPartnerId && requestedPartnerId !== partner.id) {
        throw new BadRequestException({
          code: 'CHAT_PARTNER_MISMATCH',
          message: 'partnerId does not match the authenticated partner',
        });
      }
      return partner.id;
    }

    if (requestedPartnerId) {
      if (!routedPartnerIds.includes(requestedPartnerId)) {
        throw new BadRequestException({
          code: 'CHAT_PARTNER_NOT_ROUTED',
          message: 'The selected partner is not routed to this lead',
        });
      }
      return requestedPartnerId;
    }

    if (routedPartnerIds.length === 1) {
      return routedPartnerIds[0]!;
    }

    throw new BadRequestException({
      code: 'CHAT_PARTNER_REQUIRED',
      message: 'partnerId is required when multiple partners are routed to this lead',
    });
  }

  private async assertRoomParticipant(actor: ChatActor, room: ChatRoom): Promise<void> {
    if (actor.role === 'admin') {
      return;
    }

    if (room.roomType === 'support') {
      if (room.requesterUserId === actor.userId) {
        return;
      }
      if (room.assignedAgentUserId === actor.userId) {
        return;
      }
      throw new ForbiddenException({
        code: 'CHAT_NOT_PARTICIPANT',
        message: 'You do not have access to this chat room',
      });
    }

    if (room.customerId === actor.userId) {
      return;
    }

    if (room.partnerId) {
      const partner = await this.partnerRepository.findOne({ where: { id: room.partnerId } });
      if (partner?.userId === actor.userId) {
        return;
      }
    }

    throw new ForbiddenException({
      code: 'CHAT_NOT_PARTICIPANT',
      message: 'You do not have access to this chat room',
    });
  }

  private async resolveSenderRole(actor: ChatActor, room: ChatRoom): Promise<ChatSenderRole> {
    if (room.roomType === 'support') {
      if (actor.role === 'admin' || room.assignedAgentUserId === actor.userId) {
        return 'support';
      }
      if (room.requesterUserId === actor.userId) {
        return actor.role === 'partner' ? 'partner' : 'customer';
      }
      throw new ForbiddenException({
        code: 'CHAT_NOT_PARTICIPANT',
        message: 'You do not have access to this chat room',
      });
    }

    if (room.customerId === actor.userId) {
      return 'customer';
    }
    if (room.partnerId) {
      const partner = await this.partnerRepository.findOne({ where: { id: room.partnerId } });
      if (partner?.userId === actor.userId) {
        return 'partner';
      }
    }
    if (actor.role === 'admin') {
      return 'system';
    }
    throw new ForbiddenException({
      code: 'CHAT_NOT_PARTICIPANT',
      message: 'You do not have access to this chat room',
    });
  }

  private validateMessageContent(input: SendMessageInput): void {
    const hasText = typeof input.bodyText === 'string' && input.bodyText.trim().length > 0;
    const hasImage =
      (typeof input.imageUrl === 'string' && input.imageUrl.length > 0) ||
      (typeof input.imageStorageKey === 'string' && input.imageStorageKey.length > 0);

    if (!hasText && !hasImage) {
      throw new BadRequestException({
        code: 'CHAT_MESSAGE_EMPTY',
        message: 'Provide bodyText and/or an image reference',
      });
    }
  }

  private async disableRoom(where: { leadId?: string; bookingId?: string; roomType: 'lead' | 'booking' }) {
    const room = await this.roomRepository.findOne({
      where: {
        roomType: where.roomType,
        ...(where.leadId ? { leadId: where.leadId } : {}),
        ...(where.bookingId ? { bookingId: where.bookingId } : {}),
      },
    });

    if (!room || room.status === 'disabled') {
      return room ? toChatRoomDto(room) : null;
    }

    room.status = 'disabled';
    room.disabledAt = new Date();
    const saved = await this.roomRepository.save(room);
    return toChatRoomDto(saved);
  }

  private encodeCursor(message: ChatMessage): string {
    return Buffer.from(
      JSON.stringify({ createdAt: message.createdAt.toISOString(), id: message.id }),
      'utf8',
    ).toString('base64url');
  }

  private decodeCursor(cursor: string): { createdAt: string; id: string } | null {
    try {
      const raw = Buffer.from(cursor, 'base64url').toString('utf8');
      const parsed = JSON.parse(raw) as { createdAt?: string; id?: string };
      if (!parsed.createdAt || !parsed.id) {
        return null;
      }
      return { createdAt: parsed.createdAt, id: parsed.id };
    } catch {
      return null;
    }
  }
}