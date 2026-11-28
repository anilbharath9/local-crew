import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PartnerModule } from '../partner/partner.module';
import { ChatModule } from '../chat/chat.module';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  imports: [AuthModule, PartnerModule, ChatModule],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway, ChatModule],
})
export class RealtimeModule {}
