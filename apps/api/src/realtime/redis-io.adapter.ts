import { INestApplication, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient, type RedisClientType } from 'redis';
import type { ServerOptions } from 'socket.io';

export type RedisAdapterClients = {
  pubClient: RedisClientType;
  subClient: RedisClientType;
};

/**
 * Build redis:// URL from the same REDIS_HOST / REDIS_PORT env used by BullMQ.
 */
export function buildRedisUrl(config?: {
  host?: string;
  port?: string | number;
  password?: string;
}): string {
  const host = config?.host ?? process.env.REDIS_HOST ?? 'localhost';
  const port = String(config?.port ?? process.env.REDIS_PORT ?? '6379');
  const password = config?.password ?? process.env.REDIS_PASSWORD;
  if (password) {
    return `redis://:${encodeURIComponent(password)}@${host}:${port}`;
  }
  return `redis://${host}:${port}`;
}

export async function createRedisAdapterClients(url: string): Promise<RedisAdapterClients> {
  const pubClient = createClient({ url }) as RedisClientType;
  const subClient = pubClient.duplicate();
  await Promise.all([pubClient.connect(), subClient.connect()]);
  return { pubClient, subClient };
}

/**
 * NestJS Socket.io adapter that fans broadcasts across API instances via Redis
 * (Task 78 / Req 1.1). Applied in main.ts so RealtimeGateway + ChatGateway share it.
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly adapterLogger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;
  private clients: RedisAdapterClients | null = null;

  constructor(app: INestApplication) {
    super(app);
  }

  async connectToRedis(configService?: ConfigService): Promise<void> {
    const url = buildRedisUrl({
      host: configService?.get<string>('REDIS_HOST'),
      port: configService?.get<string>('REDIS_PORT'),
      password: configService?.get<string>('REDIS_PASSWORD'),
    });

    this.clients = await createRedisAdapterClients(url);
    this.adapterConstructor = createAdapter(this.clients.pubClient, this.clients.subClient);
    this.adapterLogger.log(
      `Socket.io Redis adapter connected (${url.replace(/:[^:@/]+@/, ':***@')})`,
    );
  }

  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    } else {
      this.adapterLogger.warn(
        'Socket.io Redis adapter was not connected; falling back to in-memory adapter',
      );
    }
    return server;
  }

  async close(): Promise<void> {
    if (!this.clients) return;
    await Promise.allSettled([
      this.clients.pubClient.quit(),
      this.clients.subClient.quit(),
    ]);
    this.clients = null;
    this.adapterConstructor = null;
  }
}
