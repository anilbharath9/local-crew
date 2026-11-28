import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Observable } from 'rxjs';
import { Request } from 'express';
import { Device } from '../entities/device.entity';
import { Session } from '../entities/session.entity';
import { AuthenticatedUser } from '../guards/jwt-auth.guard';

export interface DeviceContext {
  deviceFingerprint?: string;
  platform?: 'android' | 'ios' | 'web';
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class DeviceContextInterceptor implements NestInterceptor {
  private readonly logger = new Logger('DeviceContextInterceptor');

  constructor(
    @InjectRepository(Device)
    private readonly deviceRepository: Repository<Device>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser; deviceContext?: DeviceContext }>();

    const deviceFingerprint = req.headers['x-device-fingerprint'] as string | undefined;
    const rawPlatform = req.headers['x-device-platform'] as string | undefined;
    const platform =
      rawPlatform === 'android' || rawPlatform === 'ios' || rawPlatform === 'web'
        ? rawPlatform
        : undefined;
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress;
    const userAgent = req.headers['user-agent'];

    req.deviceContext = {
      deviceFingerprint,
      platform,
      ip,
      userAgent,
    };

    // If authenticated and device fingerprint header is present, link/update device on session
    if (req.user?.userId && req.user?.sessionId && deviceFingerprint) {
      try {
        let device = await this.deviceRepository.findOne({
          where: { userId: req.user.userId, deviceFingerprint },
        });

        if (!device && platform) {
          device = this.deviceRepository.create({
            userId: req.user.userId,
            deviceFingerprint,
            platform,
            lastSeenAt: new Date(),
          });
          device = await this.deviceRepository.save(device);
        } else if (device) {
          device.lastSeenAt = new Date();
          await this.deviceRepository.save(device);
        }

        if (device) {
          await this.sessionRepository.update(
            { id: req.user.sessionId },
            { deviceId: device.id },
          );
        }
      } catch (err) {
        this.logger.warn(`Failed to link device context: ${(err as Error).message}`);
      }
    }

    return next.handle();
  }
}
