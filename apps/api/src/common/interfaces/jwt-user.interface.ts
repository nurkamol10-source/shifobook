import type { UserRole } from '@prisma/client';

/** Claims stored in the access token and attached to `request.user`. */
export interface JwtUser {
  sub: string;
  phone: string;
  role: UserRole;
  clinicId: string | null;
  telegramId: string | null;
}

export interface AccessTokenPayload extends JwtUser {
  typ: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  typ: 'refresh';
  /** Unique id, stored in Redis so refresh tokens are one-time-use. */
  jti: string;
}

export interface TelegramLinkPayload {
  typ: 'telegram_link';
  telegramId: string;
  fullName: string;
}
