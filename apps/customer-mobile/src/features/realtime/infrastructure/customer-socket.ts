import { io, type Socket } from 'socket.io-client';

import { getAccessToken } from '../../../shared/storage/secure-store';
import { getSocketBaseUrl } from '../../../shared/api/socket-url';
import type {
  BookingStatusChangedPayload,
  LeadStatusChangedPayload,
} from '../domain/types';

const SOCKET_LEAD_STATUS_CHANGED = 'lead_status_changed';
const SOCKET_BOOKING_STATUS_CHANGED = 'booking_status_changed';

let socket: Socket | null = null;

export type CustomerSocketHandlers = {
  onLeadStatusChanged: (payload: LeadStatusChangedPayload) => void;
  onBookingStatusChanged: (payload: BookingStatusChangedPayload) => void;
};

/**
 * Connect on app foreground while authenticated.
 * Gateway auto-joins `user:{customerId}` from the JWT (Task 75 / Req 16.1).
 */
export async function connectCustomerSocket(
  handlers: CustomerSocketHandlers,
): Promise<Socket | null> {
  const token = await getAccessToken();
  if (!token) {
    return null;
  }

  if (socket?.connected) {
    bindHandlers(socket, handlers);
    return socket;
  }

  socket?.disconnect();
  socket = io(getSocketBaseUrl(), {
    transports: ['websocket'],
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 8,
  });

  bindHandlers(socket, handlers);
  return socket;
}

function bindHandlers(active: Socket, handlers: CustomerSocketHandlers): void {
  active.off(SOCKET_LEAD_STATUS_CHANGED);
  active.off(SOCKET_BOOKING_STATUS_CHANGED);
  active.on(SOCKET_LEAD_STATUS_CHANGED, handlers.onLeadStatusChanged);
  active.on(SOCKET_BOOKING_STATUS_CHANGED, handlers.onBookingStatusChanged);
}

export function disconnectCustomerSocket(): void {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}
