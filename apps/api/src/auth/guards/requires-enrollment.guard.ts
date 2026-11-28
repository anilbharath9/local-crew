import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Request } from 'express';
import * as crypto from 'crypto';
import { REQUIRES_ENROLLMENT_KEY } from '../decorators/requires-enrollment.decorator';
import { AuthenticatedUser } from './jwt-auth.guard';
import { Partner } from '../../partner/entities/partner.entity';

@Injectable()
export class RequiresEnrollmentGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const metadataValue = this.reflector.getAllAndOverride<string>(REQUIRES_ENROLLMENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!metadataValue) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException({
        code: 'MISSING_TOKEN',
        message: 'Authentication required',
        correlationId: crypto.randomUUID(),
      });
    }

    const categorySlug =
      metadataValue === '__DYNAMIC__'
        ? (request.params?.categorySlug as string) || (request.body?.categorySlug as string)
        : metadataValue;

    if (!categorySlug) {
      throw new ForbiddenException({
        code: 'UNVERIFIED_SERVICE',
        message: 'Service category could not be determined for enrollment check',
        correlationId: crypto.randomUUID(),
      });
    }

    const partner = await this.partnerRepository.findOne({ where: { userId: user.userId } });
    if (!partner) {
      throw new ForbiddenException({
        code: 'UNVERIFIED_SERVICE',
        message: 'Partner account not found for user',
        correlationId: crypto.randomUUID(),
      });
    }

    // Query approved enrollment joined with service_categories by slug
    const rows = await this.dataSource.query(
      `SELECT pse.id
       FROM partner_service_enrollments pse
       INNER JOIN service_categories sc ON sc.id = pse.category_id
       WHERE pse.partner_id = $1 AND sc.slug = $2 AND pse.status = 'approved'
       LIMIT 1`,
      [partner.id, categorySlug],
    );

    if (!rows || rows.length === 0) {
      throw new ForbiddenException({
        code: 'UNVERIFIED_SERVICE',
        message: `Partner is not approved for service category '${categorySlug}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    return true;
  }
}
