import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../shared';

export const ROLES_KEY = 'kora_roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
