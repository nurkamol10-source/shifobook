import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../constants';
import { AppError } from '../errors/app-error';
import type { AccessTokenPayload } from '../interfaces/jwt-user.interface';

/**
 * Global authentication guard. Routes opt out with `@Public()`.
 * Only access tokens (`typ: "access"`) are accepted here; refresh and
 * telegram-link tokens are handled by the auth service.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;

    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_MISSING',
        message: 'A Bearer access token is required',
      });
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
      });

      if (payload.typ !== 'access' || !payload.sub) {
        throw new AppError(401, 'INVALID_TOKEN_TYPE', 'Invalid access token');
      }

      request.user = {
        sub: payload.sub,
        phone: payload.phone,
        role: payload.role,
        clinicId: payload.clinicId ?? null,
        telegramId: payload.telegramId ?? null,
      };
      return true;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: 'The access token is invalid or expired',
      });
    }
  }
}
