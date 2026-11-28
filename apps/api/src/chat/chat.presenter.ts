import { User } from '../auth/entities/user.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatRoom } from './entities/chat-room.entity';

export type ChatParticipantDto = {
  userId: string;
  displayName: string | null;
  role: 'customer' | 'partner';
};

export type ChatRoomDto = {
  id: string;
  roomType: string;
  leadId: string | null;
  bookingId: string | null;
  customerId: string | null;
  partnerId: string | null;
  requesterUserId: string | null;
  assignedAgentUserId: string | null;
  queueStatus: string | null;
  caseSubject: string | null;
  status: string;
  disabledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ChatMessageDto = {
  id: string;
  roomId: string;
  senderUserId: string;
  senderRole: string;
  bodyText: string | null;
  imageUrl: string | null;
  imageStorageKey: string | null;
  createdAt: string;
  sender?: ChatParticipantDto;
};

export type ChatMessagePageDto = {
  items: ChatMessageDto[];
  nextCursor: string | null;
};

/** Strip phone fields from any user-shaped object (Req 43.5, design privacy guardrail). */
export function stripUserPhoneFields<T extends Record<string, unknown>>(value: T): T {
  const { phoneE164: _p, phone_e164: _pe, phone: _ph, ...rest } = value as T & {
    phoneE164?: unknown;
    phone_e164?: unknown;
    phone?: unknown;
  };
  return rest as T;
}

export function toChatParticipant(user: User | null | undefined, role: 'customer' | 'partner'): ChatParticipantDto | undefined {
  if (!user) {
    return undefined;
  }
  return stripUserPhoneFields({
    userId: user.id,
    displayName: user.fullName?.trim() || null,
    role,
  });
}

export function toChatRoomDto(room: ChatRoom): ChatRoomDto {
  return {
    id: room.id,
    roomType: room.roomType,
    leadId: room.leadId ?? null,
    bookingId: room.bookingId ?? null,
    customerId: room.customerId ?? null,
    partnerId: room.partnerId ?? null,
    requesterUserId: room.requesterUserId ?? null,
    assignedAgentUserId: room.assignedAgentUserId ?? null,
    queueStatus: room.queueStatus ?? null,
    caseSubject: room.caseSubject ?? null,
    status: room.status,
    disabledAt: room.disabledAt ? room.disabledAt.toISOString() : null,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
  };
}

export function toChatMessageDto(message: ChatMessage, includeSender = true): ChatMessageDto {
  const dto: ChatMessageDto = {
    id: message.id,
    roomId: message.roomId,
    senderUserId: message.senderUserId,
    senderRole: message.senderRole,
    bodyText: message.bodyText ?? null,
    imageUrl: message.imageUrl ?? null,
    imageStorageKey: message.imageStorageKey ?? null,
    createdAt: message.createdAt.toISOString(),
  };

  if (includeSender && message.senderUser) {
    const role = message.senderRole === 'partner' ? 'partner' : 'customer';
    const sender = toChatParticipant(message.senderUser, role);
    if (sender) {
      dto.sender = sender;
    }
  }

  return stripUserPhoneFields(dto);
}