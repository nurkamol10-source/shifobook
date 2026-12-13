import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Mounts Swagger UI at `/docs` (outside the `/api/v1` prefix). */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('ShifoBook API')
    .setDescription(
      'Real-time clinic, diagnostic booking and private lab-results API for Uzbekistan. ' +
        'Money is integer tiyin serialized as a decimal string; timestamps are UTC ISO-8601.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Access token (15m)' },
      'access-token',
    )
    .addCookieAuth(
      'shifobook_refresh',
      {
        type: 'apiKey',
        in: 'cookie',
        description: 'HttpOnly refresh token (30d), rotated on every refresh',
      },
      'shifobook_refresh',
    )
    .addTag('auth', 'Telegram initData and Eskiz.uz SMS OTP authentication')
    .addTag('doctors', 'Doctor search and live Asia/Tashkent slot generation')
    .addTag('health', 'Liveness and dependency checks')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
    customSiteTitle: 'ShifoBook API docs',
  });
}
