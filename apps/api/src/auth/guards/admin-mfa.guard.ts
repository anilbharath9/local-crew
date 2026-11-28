import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Request } from 'express';
import * as crypto from 'crypto';
import { AuthenticatedUser } from './jwt-auth.guard';

@Injectable()
export class AdminMfaGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException({
        code: 'MISSING_TOKEN',
        message: 'Authentication required',
        correlationId: crypto.randomUUID(),
      });
    }

    if (user.role !== 'admin') {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message: 'Admin role required',
        correlationId: crypto.randomUUID(),
      });
    }

    if (!user.mfaVerified) {
      throw new ForbiddenException({
        code: 'MFA_REQUIRED',
        message: 'Admin MFA verification is required for this session',
        correlationId: crypto.randomUUID(),
      });
    }

    return true;
  }
}
