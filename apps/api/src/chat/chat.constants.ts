import { BOOKING_TRANSITIONS } from '@localcrew/shared-constants';
import { BookingState, LeadState } from '@localcrew/shared-types';

export type ChatRoomType = 'lead' | 'booking' | 'support';
export type ChatRoomStatus = 'active' | 'disabled';
export type ChatSenderRole = 'customer' | 'partner' | 'system' | 'support';
export type SupportQueueStatus = 'queued' | 'assigned' | 'resolved';
export type SupportQuickReplyAudience = 'customer' | 'partner';

export const TERMINAL_LEAD_STATES: readonly LeadState[] = [
  'DECLINED',
  'EXPIRED',
  'CANCELLED',
  'CONVERTED_TO_BOOKING',
] as const;

export const MIN_LEAD_CHAT_STATE: LeadState = 'ROUTED';

export const TERMINAL_BOOKING_STATES: readonly BookingState[] = (
  Object.keys(BOOKING_TRANSITIONS) as BookingState[]
).filter((state) => (BOOKING_TRANSITIONS[state]?.length ?? 0) === 0);

export const SOCKET_JOIN_ROOM = 'join_room';
export const SOCKET_SEND_MESSAGE = 'send_message';
export const SOCKET_CHAT_MESSAGE = 'chat_message';
export const SOCKET_CHAT_ROOM_DISABLED = 'chat_room_disabled';
export const SOCKET_CHAT_ERROR = 'chat_error';

export const CHAT_MESSAGE_CREATED_EVENT = 'chat.message_created';

export const SUPPORT_QUEUE_SOCKET_ROOM = 'support:queue';
export const SOCKET_SUPPORT_QUEUE_UPDATED = 'support_queue_updated';

export function chatSocketRoom(roomId: string): string {
  return `chat:${roomId}`;
}

export type QuickReplyTemplate = {
  id: string;
  label: string;
  bodyText: string;
};

const CUSTOMER_QUICK_REPLIES: QuickReplyTemplate[] = [
  { id: 'cust-booking', label: 'Booking help', bodyText: 'I need help with my booking.' },
  { id: 'cust-payment', label: 'Payment issue', bodyText: 'I have a question about a payment or refund.' },
  { id: 'cust-partner', label: 'Partner concern', bodyText: 'I need to report an issue with a partner visit.' },
  { id: 'cust-account', label: 'Account', bodyText: 'I need help with my account or profile.' },
];

const PARTNER_QUICK_REPLIES: QuickReplyTemplate[] = [
  { id: 'ptr-payout', label: 'Payout', bodyText: 'I have a question about my earnings or payout.' },
  { id: 'ptr-booking', label: 'Booking', bodyText: 'I need help with an assigned booking.' },
  { id: 'ptr-verification', label: 'Verification', bodyText: 'I need help with verification or KYC.' },
  { id: 'ptr-app', label: 'App issue', bodyText: 'I am having trouble using the partner app.' },
];

export function getStaticQuickReplyTemplates(audience: SupportQuickReplyAudience): QuickReplyTemplate[] {
  return audience === 'partner' ? [...PARTNER_QUICK_REPLIES] : [...CUSTOMER_QUICK_REPLIES];
}

export function isLeadChatEligible(status: LeadState): boolean {
  if ((TERMINAL_LEAD_STATES as readonly string[]).includes(status)) {
    return false;
  }
  const order: LeadState[] = [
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
  const minIdx = order.indexOf(MIN_LEAD_CHAT_STATE);
  const statusIdx = order.indexOf(status);
  if (statusIdx < 0 || minIdx < 0) {
    return false;
  }
  return statusIdx >= minIdx;
}

export function isBookingChatEligible(status: BookingState): boolean {
  return !(TERMINAL_BOOKING_STATES as readonly string[]).includes(status);
}