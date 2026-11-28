import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ChatService } from '../src/chat/chat.service';
import { ChatRoom } from '../src/chat/entities/chat-room.entity';
import { ChatMessage } from '../src/chat/entities/chat-message.entity';

const customerId = '22222222-2222-4222-8222-222222222222';
const partnerUserId = '44444444-4444-4444-8444-444444444444';
const agentUserId = '33333333-3333-4333-8333-333333333333';
const supportRoomId = '88888888-8888-4888-8888-888888888888';

function buildRoomRepo(store: Map<string, ChatRoom>) {
  let roomSeq = 1;
  return {
    find: vi.fn(async ({ where, order }: any) => {
      let rooms = Array.from(store.values());
      if (where?.roomType) {
        rooms = rooms.filter((r) => r.roomType === where.roomType);
      }
      if (where?.requesterUserId) {
        rooms = rooms.filter((r) => r.requesterUserId === where.requesterUserId);
      }
      if (where?.queueStatus?.['_type'] === 'in' || Array.isArray(where?.queueStatus?.value)) {
        const allowed: string[] = where.queueStatus?.value ?? where.queueStatus;
        rooms = rooms.filter((r) => r.queueStatus && allowed.includes(r.queueStatus));
      } else if (where?.queueStatus && typeof where.queueStatus === 'string') {
        rooms = rooms.filter((r) => r.queueStatus === where.queueStatus);
      }
      if (order?.createdAt === 'ASC') {
        rooms.sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
      }
      if (order?.createdAt === 'DESC') {
        rooms.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      }
      return rooms.map((r) => ({ ...r }));
    }),
    findOne: vi.fn(async ({ where }: any) => {
      if (where.id) {
        const hit = store.get(where.id);
        return hit ? { ...hit } : null;
      }
      for (const room of store.values()) {
        if (where.roomType && room.roomType !== where.roomType) continue;
        if (where.requesterUserId && room.requesterUserId !== where.requesterUserId) continue;
        if (where.status && room.status !== where.status) continue;
        if (where.leadId && room.leadId !== where.leadId) continue;
        if (where.bookingId && room.bookingId !== where.bookingId) continue;
        if (where.requesterUserId || where.leadId || where.bookingId) {
          return { ...room };
        }
      }
      return null;
    }),
    create: vi.fn((data: Partial<ChatRoom>) => ({ ...data })),
    save: vi.fn(async (entity: ChatRoom) => {
      if (!entity.id) {
        entity.id = roomSeq === 1 ? supportRoomId : `support-room-${roomSeq}`;
        roomSeq += 1;
        entity.createdAt = new Date();
      }
      entity.updatedAt = new Date();
      store.set(entity.id, { ...entity } as ChatRoom);
      return { ...entity };
    }),
  };
}

describe('Support chat (Task 77)', () => {
  let roomsStore: Map<string, ChatRoom>;
  let messagesStore: Map<string, ChatMessage>;
  let roomRepo: ReturnType<typeof buildRoomRepo>;
  let messageRepo: any;
  let chatService: ChatService;
  let prevWhatsApp: string | undefined;

  beforeEach(() => {
    roomsStore = new Map();
    messagesStore = new Map();
    prevWhatsApp = process.env.SUPPORT_WHATSAPP_E164;
    delete process.env.SUPPORT_WHATSAPP_E164;

    roomRepo = buildRoomRepo(roomsStore);

    messageRepo = {
      create: vi.fn((data: Partial<ChatMessage>) => ({ ...data })),
      save: vi.fn(async (entity: ChatMessage) => {
        if (!entity.id) {
          entity.id = 'support-msg-1';
          entity.createdAt = new Date();
        }
        messagesStore.set(entity.id, { ...entity } as ChatMessage);
        return { ...entity };
      }),
      findOne: vi.fn(async ({ where }: any) => {
        const found = messagesStore.get(where.id);
        if (!found) return null;
        return {
          ...found,
          senderUser: {
            id: found.senderUserId,
            fullName: 'Support User',
          },
        };
      }),
      createQueryBuilder: vi.fn(() => ({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        addOrderBy: vi.fn().mockReturnThis(),
        take: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn(async () => []),
      })),
    };

    chatService = new ChatService(
      roomRepo as any,
      messageRepo,
      { findOne: vi.fn() } as any,
      { find: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      { findOne: vi.fn() } as any,
      new EventEmitter2(),
    );
  });

  afterEach(() => {
    if (prevWhatsApp === undefined) {
      delete process.env.SUPPORT_WHATSAPP_E164;
    } else {
      process.env.SUPPORT_WHATSAPP_E164 = prevWhatsApp;
    }
  });

  it('openSupportRoom queues a new support case', async () => {
    const room = await chatService.openSupportRoom(
      { userId: customerId, role: 'customer' },
      { subject: 'Payment help' },
    );

    expect(room.roomType).toBe('support');
    expect(room.queueStatus).toBe('queued');
    expect(room.requesterUserId).toBe(customerId);
    expect(room.customerId).toBe(customerId);
    expect(room.caseSubject).toBe('Payment help');
  });

  it('claimSupportCase assigns an agent', async () => {
    await chatService.openSupportRoom({ userId: customerId, role: 'customer' }, {});

    const claimed = await chatService.claimSupportCase(agentUserId, supportRoomId);
    expect(claimed.assignedAgentUserId).toBe(agentUserId);
    expect(claimed.queueStatus).toBe('assigned');
  });

  it('agent messages use sender_role support', async () => {
    const room = await chatService.openSupportRoom({ userId: customerId, role: 'customer' }, {});
    await chatService.claimSupportCase(agentUserId, room.id);

    const message = await chatService.sendMessage(
      { userId: agentUserId, role: 'admin' },
      room.id,
      { bodyText: 'How can I help?' },
    );

    expect(message.senderRole).toBe('support');
  });

  it('lists support case history by requester user', async () => {
    const first = await chatService.openSupportRoom(
      { userId: customerId, role: 'customer' },
      { subject: 'A' },
    );
    await chatService.resolveSupportCase(agentUserId, first.id);

    const active = await chatService.openSupportRoom(
      { userId: customerId, role: 'customer' },
      { subject: 'B' },
    );

    const history = await chatService.listSupportCasesForUser(customerId);
    expect(history).toHaveLength(2);
    expect(history.some((c) => c.id === active.id && c.queueStatus === 'queued')).toBe(true);
    expect(history.some((c) => c.queueStatus === 'resolved')).toBe(true);
  });

  it('returns WhatsApp escalation deep link', () => {
    const link = chatService.getWhatsAppEscalationLink();
    expect(link.deepLink).toMatch(/^https:\/\/wa\.me\/919999999999\?text=/);
    expect(link.phoneE164).toBe('+919999999999');
  });

  it('exposes quick-reply templates for customers and partners', () => {
    const customer = chatService.getQuickReplyTemplates('customer');
    const partner = chatService.getQuickReplyTemplates('partner');
    expect(customer.templates.length).toBeGreaterThan(0);
    expect(partner.templates.length).toBeGreaterThan(0);
    expect(customer.templates[0]?.bodyText).toBeTruthy();
  });

  it('partner requester opens support without customer_id', async () => {
    const room = await chatService.openSupportRoom(
      { userId: partnerUserId, role: 'partner' },
      { subject: 'Payout' },
    );
    expect(room.requesterUserId).toBe(partnerUserId);
    expect(room.customerId).toBeNull();
    expect(room.queueStatus).toBe('queued');
  });
});