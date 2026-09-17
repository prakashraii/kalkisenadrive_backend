import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

export type AuthRole = 'ADMIN' | 'USER' | 'DOCTOR';

export const Roles = (...roles: AuthRole[]) => SetMetadata(ROLES_KEY, roles);
