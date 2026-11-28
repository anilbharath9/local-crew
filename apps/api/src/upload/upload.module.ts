import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { STORAGE_PROVIDER } from './providers/storage.provider.interface';
import { StubStorageProvider } from './providers/stub-storage.provider';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';

@Module({
  imports: [AuthModule],
  controllers: [UploadController],
  providers: [
    UploadService,
    {
      provide: STORAGE_PROVIDER,
      useClass: StubStorageProvider,
    },
  ],
  exports: [UploadService],
})
export class UploadModule {}
