import type { JwtUser } from './interfaces/jwt-user.interface';

declare global {
  namespace Express {
    interface Request {
      user?: JwtUser;
    }
  }
}

export {};
