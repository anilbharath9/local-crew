import { SetMetadata } from '@nestjs/common';
import { UserRole, AdminSubRole } from '../roles';

export const ROLES_KEY = 'roles';
export const ADMIN_SUB_ROLES_KEY = 'admin_sub_roles';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const AdminSubRoles = (...subRoles: AdminSubRole[]) =>
  SetMetadata(ADMIN_SUB_ROLES_KEY, subRoles);
