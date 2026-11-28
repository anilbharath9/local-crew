import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { Request } from 'express';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger('IdempotencyInterceptor');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest<Request>();
    const idempotencyKey = req.headers['idempotency-key'];

    if (idempotencyKey) {
      this.logger.debug(`Found Idempotency-Key: ${idempotencyKey}`);
      // Full Redis/DB idempotency cache check will be wired in Phase 1 / LeadModule
    }

    return next.handle();
  }
}
