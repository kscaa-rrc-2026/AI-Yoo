import 'reflect-metadata';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadConfig } from './config/configuration';

async function bootstrap() {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule);

  // All endpoints live under /api/v1/... (spec 8.2 rule 5).
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.enableCors({ origin: config.corsOrigins, credentials: true });

  // Reject unknown fields and coerce types; server-side validation is authoritative.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // Behind a load balancer / CDN, trust the proxy so req.ip is the real client IP.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  await app.listen(config.port);
  // eslint-disable-next-line no-console
  console.log(`DocFlow API (Part A) listening on :${config.port}/api/v1`);
}

void bootstrap();
