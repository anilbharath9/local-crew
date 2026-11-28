import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import * as crypto from 'crypto';
import { ROLES_KEY, ADMIN_SUB_ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole, AdminSubRole } from '../roles';
import { AuthenticatedUser } from './jwt-auth.guard';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredSubRoles = this.reflector.getAllAndOverride<AdminSubRole[]>(
      ADMIN_SUB_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if ((!requiredRoles || requiredRoles.length === 0) && (!requiredSubRoles || requiredSubRoles.length === 0)) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser & { adminSubRole?: AdminSubRole } }>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException({
        code: 'MISSING_TOKEN',
        message: 'Authentication required',
        correlationId: crypto.randomUUID(),
      });
    }

    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(user.role)) {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message: `Role '${user.role}' is not permitted to access this resource`,
        correlationId: crypto.randomUUID(),
      });
    }

    if (requiredSubRoles && requiredSubRoles.length > 0 && user.role === 'admin') {
      const subRole = user.adminSubRole;
      if (!subRole || (subRole !== 'super_admin' && !requiredSubRoles.includes(subRole))) {
        throw new ForbiddenException({
          code: 'INSUFFICIENT_PERMISSION',
          message: 'Admin sub-role lacks permission for this action',
          correlationId: crypto.randomUUID(),
        });
      }
    }

    return true;
  }
}
