import { HttpException, type HttpStatus } from '@nestjs/common';

/**
 * Domain error with a stable machine-readable code. The global filter renders it
 * as `{ success: false, error: { code, message, details } }`.
 */
export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}
