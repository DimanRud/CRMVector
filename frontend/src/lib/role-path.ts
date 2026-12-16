import type { RoleBase } from '@/types/domain';
import { useSession } from '@/stores/session';

export const ROLES: readonly RoleBase[] = ['outreach', 'coord', 'pm', 'psych', 'warehouse', 'director', 'admin', 'fund'];

export const ENABLED_ROLES: readonly RoleBase[] = ['admin'];

export function isRole(value: string): value is RoleBase {
  return (ROLES as readonly string[]).includes(value);
}

export function roleHome(role: RoleBase): string {
  return `/${role}`;
}

export function rolePath(role: RoleBase | undefined, path: string): string {
  const base = role ?? 'admin';
  if (!path || path === '/') return `/${base}`;
  return `/${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function useRolePath() {
  const base = useSession((s) => s.session?.role.base);
  return (path: string) => rolePath(base, path);
}
