import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Socket } from 'socket.io';
import { RealtimeGateway } from '../src/realtime/realtime.gateway';
import {
  BookingStatusChangedEventPayload,
  LeadRoutedEventPayload,
  LeadStatusChangedEventPayload,
} from '../src/realtime/domain-events';

function fakeSocket(token?: string): Socket & { join: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } {
  return {
    id: 'sock-1',
    handshake: {
      auth: token ? { token } : {},
      headers: {},
      query: {},
    },
    data: {},
    join: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
  } as unknown as Socket & { join: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
}

describe('RealtimeGateway (Task 27)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const partnerUserId = '22222222-2222-4222-8222-222222222222';
  const otherPartnerUserId = '33333333-3333-4333-8333-333333333333';
  const partnerId = '44444444-4444-4444-8444-444444444444';
  const otherPartnerId = '55555555-5555-4555-8555-555555555555';

  let jwtService: { verifyAsync: ReturnType<typeof vi.fn> };
  let sessionRepository: { findOne: ReturnType<typeof vi.fn> };
  let partnerRepository: { find: ReturnType<typeof vi.fn>; findOne: ReturnType<typeof vi.fn> };
  let gateway: RealtimeGateway;
  let emitByRoom: Map<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    jwtService = { verifyAsync: vi.fn() };
    sessionRepository = { findOne: vi.fn() };
    partnerRepository = { find: vi.fn(), findOne: vi.fn() };

    gateway = new RealtimeGateway(
      jwtService as any,
      sessionRepository as any,
      partnerRepository as any,
    );

    emitByRoom = new Map();
    const to = vi.fn((room: string) => {
      let emit = emitByRoom.get(room);
      if (!emit) {
        emit = vi.fn();
        emitByRoom.set(room, emit);
      }
      return { emit };
    });
    gateway.server = { to } as any;
  });

  it('joins an authenticated socket to user:{userId}', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: userId,
      sessionId: 'sess-1',
      phone: '+919999900001',
      role: 'customer',
    });
    sessionRepository.findOne.mockResolvedValue({
      id: 'sess-1',
      userId,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const client = fakeSocket('access-token');
    await gateway.handleConnection(client);

    expect(client.join).toHaveBeenCalledWith(`user:${userId}`);
    expect(client.disconnect).not.toHaveBeenCalled();
    expect(client.data.userId).toBe(userId);
  });

  it('disconnects sockets with a missing, invalid, or revoked token', async () => {
    const missing = fakeSocket();
    await gateway.handleConnection(missing);
    expect(missing.disconnect).toHaveBeenCalledWith(true);
    expect(missing.join).not.toHaveBeenCalled();

    jwtService.verifyAsync.mockRejectedValue(new Error('bad token'));
    const invalid = fakeSocket('nope');
    await gateway.handleConnection(invalid);
    expect(invalid.disconnect).toHaveBeenCalledWith(true);
    expect(invalid.join).not.toHaveBeenCalled();

    jwtService.verifyAsync.mockResolvedValue({ sub: userId, sessionId: 'sess-1' });
    sessionRepository.findOne.mockResolvedValue({
      id: 'sess-1',
      userId,
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const revoked = fakeSocket('revoked');
    await gateway.handleConnection(revoked);
    expect(revoked.disconnect).toHaveBeenCalledWith(true);
    expect(revoked.join).not.toHaveBeenCalled();
  });

  it('emits lead_routed to each routed partner user room', async () => {
    partnerRepository.find.mockResolvedValue([
      { id: partnerId, userId: partnerUserId },
      { id: otherPartnerId, userId: otherPartnerUserId },
    ]);

    const payload: LeadRoutedEventPayload = {
      leadId: 'lead-1',
      categoryId: 'cat-1',
      partnerIds: [partnerId, otherPartnerId],
      correlationId: 'corr-1',
    };

    gateway.onLeadRouted(payload);
    await vi.waitFor(() => {
      expect(emitByRoom.get(`user:${partnerUserId}`)).toBeDefined();
    });

    expect(emitByRoom.get(`user:${partnerUserId}`)).toHaveBeenCalledWith('lead_routed', {
      leadId: 'lead-1',
      categoryId: 'cat-1',
      partnerId,
      correlationId: 'corr-1',
    });
    expect(emitByRoom.get(`user:${otherPartnerUserId}`)).toHaveBeenCalledWith('lead_routed', {
      leadId: 'lead-1',
      categoryId: 'cat-1',
      partnerId: otherPartnerId,
      correlationId: 'corr-1',
    });
  });

  it('emits lead_status_changed only to the customer room', () => {
    const payload: LeadStatusChangedEventPayload = {
      leadId: 'lead-1',
      customerId: userId,
      fromState: 'SUBMITTED',
      toState: 'ROUTED',
      correlationId: 'corr-1',
    };

    gateway.onLeadStatusChanged(payload);

    expect(emitByRoom.get(`user:${userId}`)).toHaveBeenCalledWith('lead_status_changed', {
      leadId: 'lead-1',
      customerId: userId,
      fromState: 'SUBMITTED',
      toState: 'ROUTED',
      correlationId: 'corr-1',
    });
    expect(emitByRoom.size).toBe(1);
  });

  it('emits booking_status_changed to the customer and partner user rooms', async () => {
    partnerRepository.findOne.mockResolvedValue({ id: partnerId, userId: partnerUserId });

    const payload: BookingStatusChangedEventPayload = {
      bookingId: 'booking-1',
      customerId: userId,
      partnerId,
      fromState: 'ASSIGNED',
      toState: 'EN_ROUTE',
      correlationId: 'corr-2',
    };

    gateway.onBookingStatusChanged(payload);
    await vi.waitFor(() => {
      expect(emitByRoom.get(`user:${partnerUserId}`)).toBeDefined();
    });

    const body = {
      bookingId: 'booking-1',
      customerId: userId,
      partnerId,
      fromState: 'ASSIGNED',
      toState: 'EN_ROUTE',
      correlationId: 'corr-2',
    };
    expect(emitByRoom.get(`user:${userId}`)).toHaveBeenCalledWith('booking_status_changed', body);
    expect(emitByRoom.get(`user:${partnerUserId}`)).toHaveBeenCalledWith('booking_status_changed', body);
  });
});
