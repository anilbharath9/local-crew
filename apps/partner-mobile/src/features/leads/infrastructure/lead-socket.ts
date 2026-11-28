import { io, type Socket } from 'socket.io-client';

import { getAccessToken } from '../../../shared/storage/secure-store';
import { getSocketBaseUrl } from '../../../shared/api/socket-url';
import type { LeadRoutedSocketPayload } from '../domain/types';

const SOCKET_LEAD_ROUTED = 'lead_routed';

let socket: Socket | null = null;

export async function connectLeadSocket(
  onLeadRouted: (payload: LeadRoutedSocketPayload) => void,
): Promise<Socket | null> {
  const token = await getAccessToken();
  if (!token) {
    return null;
  }

  if (socket?.connected) {
    socket.off(SOCKET_LEAD_ROUTED);
    socket.on(SOCKET_LEAD_ROUTED, onLeadRouted);
    return socket;
  }

  socket?.disconnect();
  socket = io(getSocketBaseUrl(), {
    transports: ['websocket'],
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 5,
  });

  socket.on(SOCKET_LEAD_ROUTED, onLeadRouted);
  return socket;
}

export function disconnectLeadSocket(): void {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}
