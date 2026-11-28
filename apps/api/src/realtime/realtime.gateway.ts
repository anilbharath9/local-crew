import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { In, Repository } from 'typeorm';
import { JwtPayload } from '../auth/guards/jwt-auth.guard';
import { Session } from '../auth/entities/session.entity';
import { Partner } from '../partner/entities/partner.entity';
import {
  BOOKING_STATUS_CHANGED_EVENT,
  BookingStatusChangedEventPayload,
  LEAD_ROUTED_EVENT,
  LEAD_STATUS_CHANGED_EVENT,
  LeadRoutedEventPayload,
  LeadStatusChangedEventPayload,
  SOCKET_BOOKING_STATUS_CHANGED,
  SOCKET_LEAD_ROUTED,
  SOCKET_LEAD_STATUS_CHANGED,
  userRoom,
} from './domain-events';

/**
 * Vertical-slice Socket.io gateway (Task 27).
 * Authenticated sockets join `user:{userId}`. Domain events are fanned out
 * to those rooms. Multi-instance broadcast uses RedisIoAdapter (Task 78).
 */
@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const userId = await this.authenticate(client);
    if (!userId) {
      client.disconnect(true);
      return;
    }

    client.data.userId = userId;
    await client.join(userRoom(userId));
    this.logger.log(`Socket ${client.id} joined ${userRoom(userId)}`);
  }

  @OnEvent(LEAD_ROUTED_EVENT)
  onLeadRouted(payload: LeadRoutedEventPayload): void {
    void this.fanOutLeadRouted(payload).catch((error: unknown) => {
      this.logger.error(
        `Failed to emit lead_routed for lead ${payload.leadId}`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  }

  @OnEvent(LEAD_STATUS_CHANGED_EVENT)
  onLeadStatusChanged(payload: LeadStatusChangedEventPayload): void {
    if (!this.server) {
      this.logger.warn('Socket server not ready; dropping lead_status_changed');
      return;
    }

    this.server.to(userRoom(payload.customerId)).emit(SOCKET_LEAD_STATUS_CHANGED, {
      leadId: payload.leadId,
      customerId: payload.customerId,
      fromState: payload.fromState,
      toState: payload.toState,
      correlationId: payload.correlationId,
    });
  }

  @OnEvent(BOOKING_STATUS_CHANGED_EVENT)
  onBookingStatusChanged(payload: BookingStatusChangedEventPayload): void {
    void this.fanOutBookingStatus(payload).catch((error: unknown) => {
      this.logger.error(
        `Failed to emit booking_status_changed for booking ${payload.bookingId}`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  }

  private async fanOutLeadRouted(payload: LeadRoutedEventPayload): Promise<void> {
    if (!this.server || payload.partnerIds.length === 0) {
      return;
    }

    const partners = await this.partnerRepository.find({
      where: { id: In(payload.partnerIds) },
    });
    const userIdByPartnerId = new Map(partners.map((partner) => [partner.id, partner.userId]));

    for (const partnerId of payload.partnerIds) {
      const userId = userIdByPartnerId.get(partnerId);
      if (!userId) {
        this.logger.warn(
          `No user for partner ${partnerId} while emitting lead_routed for lead ${payload.leadId}`,
        );
        continue;
      }

      this.server.to(userRoom(userId)).emit(SOCKET_LEAD_ROUTED, {
        leadId: payload.leadId,
        categoryId: payload.categoryId,
        partnerId,
        correlationId: payload.correlationId,
      });
    }
  }

  private async fanOutBookingStatus(payload: BookingStatusChangedEventPayload): Promise<void> {
    if (!this.server) {
      this.logger.warn('Socket server not ready; dropping booking_status_changed');
      return;
    }

    const body = {
      bookingId: payload.bookingId,
      customerId: payload.customerId,
      partnerId: payload.partnerId,
      fromState: payload.fromState,
      toState: payload.toState,
      correlationId: payload.correlationId,
    };

    this.server.to(userRoom(payload.customerId)).emit(SOCKET_BOOKING_STATUS_CHANGED, body);

    const partner = await this.partnerRepository.findOne({
      where: { id: payload.partnerId },
    });
    if (!partner) {
      this.logger.warn(
        `No user for partner ${payload.partnerId} while emitting booking_status_changed for booking ${payload.bookingId}`,
      );
      return;
    }

    if (partner.userId === payload.customerId) {
      return;
    }

    this.server.to(userRoom(partner.userId)).emit(SOCKET_BOOKING_STATUS_CHANGED, body);
  }

  private async authenticate(client: Socket): Promise<string | null> {
    const token = this.extractToken(client);
    if (!token) {
      return null;
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      return null;
    }

    if (!payload.sub || !payload.sessionId) {
      return null;
    }

    const session = await this.sessionRepository.findOne({
      where: { id: payload.sessionId, userId: payload.sub },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      return null;
    }

    return payload.sub;
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.['token'];
    if (typeof authToken === 'string' && authToken.length > 0) {
      return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken;
    }

    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      const token = header.slice(7).trim();
      return token.length > 0 ? token : null;
    }

    const queryToken = client.handshake.query?.['token'];
    if (typeof queryToken === 'string' && queryToken.length > 0) {
      return queryToken;
    }
    if (Array.isArray(queryToken)) {
      const first = queryToken[0];
      if (typeof first === 'string' && first.length > 0) {
        return first;
      }
    }

    return null;
  }
}
