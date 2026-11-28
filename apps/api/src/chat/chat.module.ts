import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Lead } from '../lead/entities/lead.entity';
import { LeadRouting } from '../lead/entities/lead-routing.entity';
import { Booking } from '../booking/entities/booking.entity';
import { Partner } from '../partner/entities/partner.entity';
import { ChatRoom } from './entities/chat-room.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatLifecycleListener } from './chat-lifecycle.listener';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      ChatRoom,
      ChatMessage,
      Lead,
      LeadRouting,
      Booking,
      Partner,
    ]),
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway, ChatLifecycleListener],
  exports: [ChatService, ChatGateway],
})
export class ChatModule {}