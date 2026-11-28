import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { Session } from '../auth/entities/session.entity';
import { authenticateSocket } from '../realtime/socket-auth.helper';
import { userRoom } from '../realtime/domain-events';
import {
  CHAT_MESSAGE_CREATED_EVENT,
  chatSocketRoom,
  SOCKET_CHAT_ERROR,
  SOCKET_CHAT_MESSAGE,
  SOCKET_JOIN_ROOM,
  SOCKET_SEND_MESSAGE,
  SOCKET_SUPPORT_QUEUE_UPDATED,
  SUPPORT_QUEUE_SOCKET_ROOM,
} from './chat.constants';
import { ChatService, ChatMessageCreatedPayload } from './chat.service';

type JoinRoomBody = {
  roomId?: string;
  leadId?: string;
  bookingId?: string;
  partnerId?: string;
  support?: boolean;
};

type SendMessageBody = {
  roomId: string;
  bodyText?: string;
  imageUrl?: string;
  imageStorageKey?: string;
};

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly chatService: ChatService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const userId = await authenticateSocket(client, this.jwtService, this.sessionRepository);
    if (!userId) {
      client.disconnect(true);
      return;
    }

    client.data.userId = userId;
    await client.join(userRoom(userId));

    const role = client.data.role as string | undefined;
    if (role === 'admin') {
      await client.join(SUPPORT_QUEUE_SOCKET_ROOM);
      this.logger.log(`Chat socket ${client.id} joined ${SUPPORT_QUEUE_SOCKET_ROOM}`);
    }

    this.logger.log(`Chat socket ${client.id} joined ${userRoom(userId)}`);
  }

  @SubscribeMessage(SOCKET_JOIN_ROOM)
  async onJoinRoom(@ConnectedSocket() client: Socket, @MessageBody() body: JoinRoomBody) {
    const userId = client.data.userId as string | undefined;
    const role = (client.data.role as 'customer' | 'partner' | 'admin' | undefined) ?? 'customer';

    if (!userId) {
      client.emit(SOCKET_CHAT_ERROR, { code: 'UNAUTHENTICATED', message: 'Socket is not authenticated' });
      return;
    }

    try {
      const room = await this.chatService.resolveRoomForJoin(
        { userId, role },
        {
          roomId: body.roomId,
          leadId: body.leadId,
          bookingId: body.bookingId,
          partnerId: body.partnerId,
          support: body.support,
        },
      );

      await client.join(chatSocketRoom(room.id));
      return { ok: true, room };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to join room';
      client.emit(SOCKET_CHAT_ERROR, { code: 'JOIN_FAILED', message });
      return { ok: false, error: message };
    }
  }

  @SubscribeMessage(SOCKET_SEND_MESSAGE)
  async onSendMessage(@ConnectedSocket() client: Socket, @MessageBody() body: SendMessageBody) {
    const userId = client.data.userId as string | undefined;
    const role = (client.data.role as 'customer' | 'partner' | 'admin' | undefined) ?? 'customer';

    if (!userId) {
      client.emit(SOCKET_CHAT_ERROR, { code: 'UNAUTHENTICATED', message: 'Socket is not authenticated' });
      return;
    }

    if (!body?.roomId) {
      client.emit(SOCKET_CHAT_ERROR, { code: 'ROOM_REQUIRED', message: 'roomId is required' });
      return;
    }

    try {
      await client.join(chatSocketRoom(body.roomId));
      const message = await this.chatService.sendMessage(
        { userId, role },
        body.roomId,
        {
          bodyText: body.bodyText,
          imageUrl: body.imageUrl,
          imageStorageKey: body.imageStorageKey,
        },
      );
      return { ok: true, message };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to send message';
      client.emit(SOCKET_CHAT_ERROR, { code: 'SEND_FAILED', message });
      return { ok: false, error: message };
    }
  }

  @OnEvent(CHAT_MESSAGE_CREATED_EVENT)
  onChatMessageCreated(payload: ChatMessageCreatedPayload): void {
    if (!this.server) {
      this.logger.warn('Socket server not ready; dropping chat message broadcast');
      return;
    }

    this.server.to(chatSocketRoom(payload.roomId)).emit(SOCKET_CHAT_MESSAGE, payload.message);

    if (payload.roomType === 'support') {
      if (payload.requesterUserId) {
        this.server.to(userRoom(payload.requesterUserId)).emit(SOCKET_CHAT_MESSAGE, payload.message);
      }
      if (payload.assignedAgentUserId) {
        this.server
          .to(userRoom(payload.assignedAgentUserId))
          .emit(SOCKET_CHAT_MESSAGE, payload.message);
      }
      if (payload.queueStatus === 'queued') {
        this.server.to(SUPPORT_QUEUE_SOCKET_ROOM).emit(SOCKET_SUPPORT_QUEUE_UPDATED, {
          roomId: payload.roomId,
          event: 'message',
        });
      }
      return;
    }

    if (payload.customerId) {
      this.server.to(userRoom(payload.customerId)).emit(SOCKET_CHAT_MESSAGE, payload.message);
    }
    if (payload.partnerUserId) {
      this.server.to(userRoom(payload.partnerUserId)).emit(SOCKET_CHAT_MESSAGE, payload.message);
    }
  }
}