import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Device } from '../auth/entities/device.entity';
import { User } from '../auth/entities/user.entity';
import { Partner } from '../partner/entities/partner.entity';
import { NotificationDedupStore } from './notification-dedup.store';
import { NotificationService } from './notification.service';
import { FcmPushProvider } from './providers/fcm-push.provider';
import { PUSH_PROVIDER } from './providers/push.provider.interface';
import { StubPushProvider } from './providers/stub-push.provider';

@Module({
  imports: [
    ConfigModule,
    AuthModule,
    TypeOrmModule.forFeature([Device, Partner, User]),
  ],
  providers: [
    NotificationService,
    NotificationDedupStore,
    StubPushProvider,
    FcmPushProvider,
    {
      provide: PUSH_PROVIDER,
      inject: [ConfigService, StubPushProvider, FcmPushProvider],
      useFactory: (
        config: ConfigService,
        stub: StubPushProvider,
        fcm: FcmPushProvider,
      ) => {
        const useStub = config.get<string>('USE_STUB_PUSH', 'true') !== 'false';
        return useStub ? stub : fcm;
      },
    },
  ],
  exports: [NotificationService, PUSH_PROVIDER],
})
export class NotificationModule {}
