import { createServer, type Server as HttpServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import {
  buildRedisUrl,
  createRedisAdapterClients,
  type RedisAdapterClients,
} from '../src/realtime/redis-io.adapter';

const ROOM = 'smoke:cross-instance';
const EVENT = 'smoke_ping';
const REDIS_URL = buildRedisUrl();

async function redisReachable(): Promise<boolean> {
  try {
    const clients = await createRedisAdapterClients(REDIS_URL);
    await Promise.all([clients.pubClient.ping(), clients.subClient.ping()]);
    await Promise.all([clients.pubClient.quit(), clients.subClient.quit()]);
    return true;
  } catch {
    return false;
  }
}

function listen(httpServer: HttpServer): Promise<number> {
  return new Promise((resolve, reject) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const address = httpServer.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Failed to bind ephemeral port'));
        return;
      }
      resolve(address.port);
    });
  });
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/**
 * Smoke test for Task 78: two Socket.io servers (stand-ins for two NestJS API
 * instances) share a Redis adapter; a broadcast from instance 1 reaches the
 * client connected to instance 2.
 */
describe('Socket.io Redis adapter multi-instance smoke (Task 78)', () => {
  let available = false;
  let clientsA: RedisAdapterClients;
  let clientsB: RedisAdapterClients;
  let httpA: HttpServer;
  let httpB: HttpServer;
  let ioA: Server;
  let ioB: Server;
  let portA: number;
  let portB: number;

  beforeAll(async () => {
    available = await redisReachable();
    if (!available) {
      return;
    }

    clientsA = await createRedisAdapterClients(REDIS_URL);
    clientsB = await createRedisAdapterClients(REDIS_URL);

    httpA = createServer();
    httpB = createServer();
    ioA = new Server(httpA, { cors: { origin: true } });
    ioB = new Server(httpB, { cors: { origin: true } });

    ioA.adapter(createAdapter(clientsA.pubClient, clientsA.subClient));
    ioB.adapter(createAdapter(clientsB.pubClient, clientsB.subClient));

    ioA.on('connection', (socket) => {
      socket.join(ROOM);
    });
    ioB.on('connection', (socket) => {
      socket.join(ROOM);
    });

    portA = await listen(httpA);
    portB = await listen(httpB);
  }, 20_000);

  afterAll(async () => {
    if (!available) return;

    await Promise.allSettled([
      new Promise<void>((resolve) => ioA.close(() => resolve())),
      new Promise<void>((resolve) => ioB.close(() => resolve())),
    ]);
    await Promise.allSettled([
      clientsA.pubClient.quit(),
      clientsA.subClient.quit(),
      clientsB.pubClient.quit(),
      clientsB.subClient.quit(),
    ]);
  });

  it('delivers a room emit from instance 1 to a client on instance 2', async (ctx) => {
    if (!available) {
      // Redis not running in this environment — skip without failing offline unit runs.
      ctx.skip();
      return;
    }

    const clientOnB: ClientSocket = ioClient(`http://127.0.0.1:${portB}`, {
      transports: ['websocket'],
      forceNew: true,
    });

    await new Promise<void>((resolve, reject) => {
      clientOnB.once('connect', () => resolve());
      clientOnB.once('connect_error', reject);
    });

    // Give the Redis adapter a beat to register the room membership across instances.
    await new Promise((r) => setTimeout(r, 150));

    const received = waitForEvent<{ from: string; token: string }>(clientOnB, EVENT);
    const token = `t78-${Date.now()}`;
    ioA.to(ROOM).emit(EVENT, { from: 'instance-1', token });

    const payload = await received;
    expect(payload.from).toBe('instance-1');
    expect(payload.token).toBe(token);

    clientOnB.close();
  }, 15_000);
});
