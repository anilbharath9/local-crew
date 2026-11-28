import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { RedisIoAdapter } from './realtime/redis-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');
  const config = app.get(ConfigService);

  // Multi-instance Socket.io fan-out via Redis (Task 78 / Req 1.1)
  const redisIoAdapter = new RedisIoAdapter(app);
  try {
    await redisIoAdapter.connectToRedis(config);
    app.useWebSocketAdapter(redisIoAdapter);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`Failed to connect Socket.io Redis adapter: ${message}`);
    throw error;
  }

  // Enable CORS
  app.enableCors();

  // Versioning prefix: /v1
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global Interceptors
  app.useGlobalInterceptors(new LoggingInterceptor(), new IdempotencyInterceptor());

  // Swagger Documentation setup at /v1/docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Local Crew API')
    .setDescription('Local Crew multi-service platform API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('v1/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`Local Crew API is running on: http://localhost:${port}/v1`);
  // eslint-disable-next-line no-console
  console.log(`Swagger documentation available at: http://localhost:${port}/v1/docs`);
}

bootstrap();
