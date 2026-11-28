import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ChatService } from '../src/chat/chat.service';
import { ChatRoom } from '../src/chat/entities/chat-room.entity';
import { ChatMessage } from '../src/chat/entities/chat-message.entity';

const customerId = '22222222-2222-4222-8222-222222222222';
const partnerUserId = '44444444-4444-4444-8444-444444444444';
const partnerId = '55555555-5555-4555-8555-555555555555';
const leadId = '66666666-6666-4666-8666-666666666666';
const roomId = '77777777-7777-4777-8777-777777777777';

function collectPhoneKeyHits(value: unknown, hits: string[] = [], path = ''): string[] {
  if (value === null || typeof value !== 'object') {
    return hits;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      collectPhoneKeyHits(value[i], hits, `${path}[${i}]`);
    }
    return hits;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const nextPath = path ? `${path}.${key}` : key;
    if (key === 'phoneE164' || key === 'phone_e164') {
      hits.push(nextPath);
    }
    collectPhoneKeyHits(child, hits, nextPath);
  }
  return hits;
}

describe('ChatService & chat payloads (Task 76)', () => {
  let roomsStore: Map<string, ChatRoom>;
  let messagesStore: Map<string, ChatMessage>;
  let messageSeq: number;

  let roomRepo: any;
  let messageRepo: any;
  let leadRepo: any;
  let routingRepo: any;
  let bookingRepo: any;
  let partnerRepo: any;
  let eventEmitter: EventEmitter2;
  let chatService: ChatService;

  beforeEach(() => {
    roomsStore = new Map();
    messagesStore = new Map();
    messageSeq = 1;

    roomRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id) {
          return roomsStore.get(where.id) ? { ...roomsStore.get(where.id)! } : null;
        }
        for (const room of roomsStore.values()) {
          if (where.roomType && room.roomType !== where.roomType) continue;
          if (where.leadId && room.leadId !== where.leadId) continue;
          if (where.bookingId && room.bookingId !== where.bookingId) continue;
          if (where.leadId || where.bookingId) {
            return { ...room };
          }
        }
        return null;
      }),
      create: vi.fn((data: Partial<ChatRoom>) => ({ ...data })),
      save: vi.fn(async (entity: ChatRoom) => {
        if (!entity.id) {
          entity.id = roomId;
          entity.createdAt = new Date();
        }
        entity.updatedAt = new Date();
        roomsStore.set(entity.id, { ...entity } as ChatRoom);
        return { ...entity };
      }),
    };

    messageRepo = {
      create: vi.fn((data: Partial<ChatMessage>) => ({ ...data })),
      save: vi.fn(async (entity: ChatMessage) => {
        if (!entity.id) {
          entity.id = `msg-${messageSeq++}`;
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
            fullName: found.senderUserId === customerId ? 'Customer User' : 'Partner User',
            phoneE164: '+9199999888777',
            role: found.senderRole === 'partner' ? 'partner' : 'customer',
          },
        };
      }),
      createQueryBuilder: vi.fn(() => {
        const state: { cursor?: { createdAt: string; id: string } } = {};
        const chain: any = {
          leftJoinAndSelect: vi.fn(() => chain),
          where: vi.fn(() => chain),
          orderBy: vi.fn(() => chain),
          addOrderBy: vi.fn(() => chain),
          take: vi.fn(() => chain),
          andWhere: vi.fn((_sql: string, cursor: { createdAt: string; id: string }) => {
            state.cursor = cursor;
            return chain;
          }),
          getMany: vi.fn(async () => {
            let rows = Array.from(messagesStore.values()).sort((a, b) => {
              const at = a.createdAt?.getTime() ?? 0;
              const bt = b.createdAt?.getTime() ?? 0;
              if (at !== bt) return bt - at;
              return (b.id ?? '').localeCompare(a.id ?? '');
            });

            if (state.cursor) {
              const cursorTime = new Date(state.cursor.createdAt).getTime();
              rows = rows.filter((row) => {
                const t = row.createdAt?.getTime() ?? 0;
                if (t < cursorTime) return true;
                if (t === cursorTime && (row.id ?? '') < state.cursor!.id) return true;
                return false;
              });
            }

            return rows.slice(0, 3).map((row) => ({
              ...row,
              senderUser: {
                id: row.senderUserId,
                fullName: 'Listed User',
                phoneE164: '+9191111222333',
              },
            }));
          }),
        };
        return chain;
      }),
    };

    leadRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id !== leadId) return null;
        return {
          id: leadId,
          customerId,
          status: 'ROUTED',
        };
      }),
    };

    routingRepo = {
      find: vi.fn(async () => [{ leadId, partnerId, routedAt: new Date() }]),
    };

    bookingRepo = { findOne: vi.fn(async () => null) };

    partnerRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.id === partnerId) {
          return { id: partnerId, userId: partnerUserId };
        }
        if (where.userId === partnerUserId) {
          return { id: partnerId, userId: partnerUserId };
        }
        return null;
      }),
    };

    eventEmitter = new EventEmitter2();
    vi.spyOn(eventEmitter, 'emit');

    chatService = new ChatService(
      roomRepo,
      messageRepo,
      leadRepo,
      routingRepo,
      bookingRepo,
      partnerRepo,
      eventEmitter,
    );

    roomsStore.set(roomId, {
      id: roomId,
      roomType: 'lead',
      leadId,
      bookingId: null,
      customerId,
      partnerId,
      status: 'active',
      disabledAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    } as ChatRoom);
  });

  it('creates a lead-scoped room after routing and sends a text message', async () => {
    roomsStore.clear();

    const room = await chatService.getOrCreateRoom(
      { userId: customerId, role: 'customer' },
      { leadId, partnerId },
    );
    expect(room.id).toBeTruthy();
    expect(room.leadId).toBe(leadId);

    const message = await chatService.sendMessage(
      { userId: customerId, role: 'customer' },
      room.id,
      { bodyText: 'Hello partner' },
    );

    expect(message.bodyText).toBe('Hello partner');
    expect(message.senderRole).toBe('customer');
    expect(eventEmitter.emit).toHaveBeenCalled();
  });

  it('paginates messages with a cursor and never exposes phone_e164 in API payloads', async () => {
    for (let i = 0; i < 5; i++) {
      const entity = {
        id: `older-${i}`,
        roomId,
        senderUserId: customerId,
        senderRole: 'customer' as const,
        bodyText: `m-${i}`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
      };
      messagesStore.set(entity.id, entity as ChatMessage);
    }

    const firstPage = await chatService.getRoomMessages(
      { userId: customerId, role: 'customer' },
      roomId,
      undefined,
      2,
    );

    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.nextCursor).toBeTruthy();

    const secondPage = await chatService.getRoomMessages(
      { userId: customerId, role: 'customer' },
      roomId,
      firstPage.nextCursor!,
      2,
    );

    expect(secondPage.items.length).toBeGreaterThanOrEqual(1);
    expect(collectPhoneKeyHits(firstPage)).toEqual([]);
    expect(collectPhoneKeyHits(secondPage)).toEqual([]);

    const sent = await chatService.sendMessage(
      { userId: partnerUserId, role: 'partner' },
      roomId,
      { bodyText: 'Reply without phone leak' },
    );
    expect(collectPhoneKeyHits(sent)).toEqual([]);
    expect(JSON.stringify(sent)).not.toMatch(/\+919/);
  });

  it('blocks sendMessage when the room is disabled (terminal lead/booking)', async () => {
    const disabledRoom = roomsStore.get(roomId)!;
    disabledRoom.status = 'disabled';
    disabledRoom.disabledAt = new Date();
    roomsStore.set(roomId, disabledRoom);

    await expect(
      chatService.sendMessage(
        { userId: customerId, role: 'customer' },
        roomId,
        { bodyText: 'Should fail' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await chatService.disableRoomOnLeadStatus(leadId, 'CANCELLED');
    const updated = roomsStore.get(roomId)!;
    expect(updated.status).toBe('disabled');
    expect(updated.disabledAt).toBeTruthy();
  });
});