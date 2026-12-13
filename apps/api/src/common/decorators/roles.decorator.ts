import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../constants';

/** Restricts a route to the given roles. `SUPER_ADMIN` is not implicit. */
export const Roles = (...roles: readonly UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
