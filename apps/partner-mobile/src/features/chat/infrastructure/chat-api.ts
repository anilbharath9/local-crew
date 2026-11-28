import { apiFetch } from '../../../shared/api/client';
import type {
  ChatMessage,
  ChatMessagePage,
  ChatRoom,
  SupportQuickReply,
  WhatsAppEscalation,
} from '../domain/types';

export class ChatApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ChatApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | { message?: string } };
    if (typeof body.message === 'string') return body.message;
    if (body.message && typeof body.message === 'object' && body.message.message) {
      return body.message.message;
    }
  } catch {
    // ignore
  }
  return `Request failed (${response.status})`;
}

export async function openChatRoom(input: {
  leadId?: string;
  bookingId?: string;
  partnerId?: string;
  support?: boolean;
  subject?: string;
}): Promise<ChatRoom> {
  const response = await apiFetch('/chat/rooms', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  return (await response.json()) as ChatRoom;
}

export async function fetchSupportTemplates(): Promise<SupportQuickReply[]> {
  const response = await apiFetch('/chat/support/templates');
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  const body = (await response.json()) as { templates?: SupportQuickReply[] };
  return body.templates ?? [];
}

export async function fetchWhatsAppEscalation(): Promise<WhatsAppEscalation> {
  const response = await apiFetch('/chat/support/whatsapp');
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  return (await response.json()) as WhatsAppEscalation;
}

export async function fetchSupportCases(): Promise<ChatRoom[]> {
  const response = await apiFetch('/chat/support/cases');
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  const body = (await response.json()) as ChatRoom[] | { items?: ChatRoom[] };
  return Array.isArray(body) ? body : (body.items ?? []);
}

export async function fetchChatMessages(
  roomId: string,
  cursor?: string | null,
  limit = 40,
): Promise<ChatMessagePage> {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  params.set('limit', String(limit));
  const response = await apiFetch(`/chat/rooms/${roomId}/messages?${params.toString()}`);
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  return (await response.json()) as ChatMessagePage;
}

export async function sendChatMessage(
  roomId: string,
  input: { bodyText?: string; imageUrl?: string; imageStorageKey?: string },
): Promise<ChatMessage> {
  const response = await apiFetch(`/chat/rooms/${roomId}/messages`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  return (await response.json()) as ChatMessage;
}

export type ChatPresignResult = {
  uploadUrl: string;
  storageKey: string;
  headers: Record<string, string>;
  publicUrl?: string | null;
};

export async function presignChatImage(input: {
  mimeType: string;
  fileSizeBytes: number;
  fileName?: string;
}): Promise<ChatPresignResult> {
  const response = await apiFetch('/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({
      purpose: 'chat_image',
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      fileName: input.fileName,
    }),
  });
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response));
  }
  return (await response.json()) as ChatPresignResult;
}
