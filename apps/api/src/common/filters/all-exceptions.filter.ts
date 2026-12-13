import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

interface ErrorBody {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  issues?: unknown;
  error?: unknown;
}

function defaultCodeFor(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}

/**
 * Renders every failure with a stable shape and never logs request bodies
 * (which may contain patient names/phones). Only the route and status are logged.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Internal server error';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
        code = defaultCodeFor(status);
      } else if (typeof body === 'object' && body !== null) {
        const payload = body as ErrorBody;
        code =
          typeof payload.code === 'string'
            ? payload.code
            : typeof payload.error === 'string'
              ? payload.error
              : defaultCodeFor(status);

        if (Array.isArray(payload.message)) {
          message = payload.message.join(', ');
        } else if (typeof payload.message === 'string') {
          message = payload.message;
        } else {
          message = exception.message;
        }

        details = payload.details ?? payload.issues;
      } else {
        message = exception.message;
        code = defaultCodeFor(status);
      }
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${request.method} ${request.originalUrl} -> ${status} (${code})`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    if (status === HttpStatus.TOO_MANY_REQUESTS && details && typeof details === 'object') {
      const retryAfter = (details as Record<string, unknown>).retryAfterSeconds;
      if (typeof retryAfter === 'number' && retryAfter > 0) {
        response.setHeader('Retry-After', String(Math.ceil(retryAfter)));
      }
    }

    response.status(status).json({
      success: false,
      error: {
        code,
        message,
        ...(details === undefined ? {} : { details }),
      },
      requestId:
        typeof request.headers['x-request-id'] === 'string'
          ? request.headers['x-request-id']
          : null,
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
    });
  }
}
