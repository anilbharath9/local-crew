import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { JwtPayload } from '../auth/guards/jwt-auth.guard';
import { Session } from '../auth/entities/session.entity';

export function extractSocketToken(client: Socket): string | null {
  const authToken = client.handshake.auth?.['token'];
  if (typeof authToken === 'string' && authToken.length > 0) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken;
  }

  const header = client.handshake.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    return token.length > 0 ? token : null;
  }

  const queryToken = client.handshake.query?.['token'];
  if (typeof queryToken === 'string' && queryToken.length > 0) {
    return queryToken;
  }
  if (Array.isArray(queryToken)) {
    const first = queryToken[0];
    if (typeof first === 'string' && first.length > 0) {
      return first;
    }
  }

  return null;
}

export async function authenticateSocket(
  client: Socket,
  jwtService: JwtService,
  sessionRepository: Repository<Session>,
): Promise<string | null> {
  const token = extractSocketToken(client);
  if (!token) {
    return null;
  }

  let payload: JwtPayload;
  try {
    payload = await jwtService.verifyAsync<JwtPayload>(token);
  } catch {
    return null;
  }

  if (!payload.sub || !payload.sessionId) {
    return null;
  }

  const session = await sessionRepository.findOne({
    where: { id: payload.sessionId, userId: payload.sub },
  });

  if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
    return null;
  }

  client.data.role = payload.role;
  return payload.sub;
}