import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ZodValidationPipe } from './common/pipes/zod-validation.pipe';
import { setupSwagger } from './common/swagger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const configService = app.get(ConfigService);

  const prefix = (configService.get<string>('API_PREFIX') ?? '/api/v1').replace(/^\/+|\/+$/g, '');
  app.setGlobalPrefix(prefix);

  app.use(cookieParser());
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const configuredOrigins = (configService.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origins = [
    ...new Set([
      configService.getOrThrow<string>('PATIENT_APP_URL'),
      configService.getOrThrow<string>('CLINIC_PORTAL_URL'),
      configService.getOrThrow<string>('TELEGRAM_MINI_APP_URL'),
      ...configuredOrigins,
    ]),
  ];

  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  setupSwagger(app);

  const port = Number(configService.get<string>('API_PORT') ?? 4000);
  await app.listen(port);

  Logger.log(
    `ShifoBook API listening on http://localhost:${port}/${prefix} (docs: http://localhost:${port}/docs)`,
    'Bootstrap',
  );
}

void bootstrap();
