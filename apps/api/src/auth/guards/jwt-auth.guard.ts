import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Request } from 'express';
import * as crypto from 'crypto';
import { Session } from '../entities/session.entity';

export interface AuthenticatedUser {
  userId: string;
  phone: string;
  role: 'customer' | 'partner' | 'admin';
  deviceId?: string;
  sessionId: string;
  mfaVerified: boolean;
}

export interface JwtPayload {
  sub: string;
  phone: string;
  role: 'customer' | 'partner' | 'admin';
  deviceId?: string;
  sessionId: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'MISSING_TOKEN',
        message: 'Missing or invalid Authorization header',
        correlationId: crypto.randomUUID(),
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException({
        code: 'MISSING_TOKEN',
        message: 'Access token is required',
        correlationId: crypto.randomUUID(),
      });
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Access token is invalid or expired',
        correlationId: crypto.randomUUID(),
      });
    }

    if (!payload.sessionId) {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Token is missing session context',
        correlationId: crypto.randomUUID(),
      });
    }

    const session = await this.sessionRepository.findOne({
      where: { id: payload.sessionId, userId: payload.sub },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: 'Session has been revoked or expired',
        correlationId: crypto.randomUUID(),
      });
    }

    request.user = {
      userId: payload.sub,
      phone: payload.phone,
      role: payload.role,
      deviceId: payload.deviceId,
      sessionId: payload.sessionId,
      mfaVerified: session.mfaVerified,
    };

    return true;
  }
}
