export type ChatRoom = {
  id: string;
  roomType: 'lead' | 'booking' | 'support' | string;
  leadId: string | null;
  bookingId: string | null;
  customerId: string | null;
  partnerId: string | null;
  status: 'active' | 'disabled' | string;
  disabledAt: string | null;
  createdAt: string;
  updatedAt: string;
  requesterUserId?: string | null;
  assignedAgentUserId?: string | null;
  queueStatus?: 'queued' | 'assigned' | 'resolved' | string | null;
  caseSubject?: string | null;
};

export type SupportQuickReply = {
  id: string;
  label: string;
  bodyText: string;
};

export type WhatsAppEscalation = {
  deepLink: string;
  phoneE164: string;
};

export type ChatMessage = {
  id: string;
  roomId: string;
  senderUserId: string;
  senderRole: 'customer' | 'partner' | 'system' | string;
  bodyText: string | null;
  imageUrl: string | null;
  imageStorageKey: string | null;
  createdAt: string;
  sender?: {
    userId: string;
    displayName: string | null;
    role: 'customer' | 'partner';
  };
};

export type ChatMessagePage = {
  items: ChatMessage[];
  nextCursor: string | null;
};
