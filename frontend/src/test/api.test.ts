import { afterEach, describe, expect, it } from 'vitest';
import { api, ApiError, setAuthToken } from '@/lib/api';
import { ROLE_CREDENTIALS } from '@/mocks/credentials';

describe('REST API via MSW', () => {
  afterEach(() => {
    window.localStorage.clear();
    setAuthToken(null);
  });

  it('rejects unauthenticated requests and invalid credentials, then logs in as admin', async () => {
    await expect(api.session()).rejects.toMatchObject({ status: 401 });
    await expect(api.clients()).rejects.toMatchObject({ status: 401 });
    await expect(api.login({ login: 'admin', password: 'wrong' })).rejects.toMatchObject({ status: 401 });
    await expect(api.login({ login: 'demo.outreach', password: 'demo' })).rejects.toMatchObject({ status: 401 });

    const { token, role } = await api.login({ login: 'admin', password: 'admin' });
    setAuthToken(token);
    expect(role).toBe('admin');

    const session = await api.session();
    expect(session.role.base).toBe('admin');
    expect(session.user.login).toBe('admin');
    expect(session.users).toHaveLength(1);

    const page = await api.clients({ page: 1, per: 5, sort: 'uik', dir: 'asc' });
    expect(page.items).toHaveLength(5);
    expect(page.total).toBeGreaterThan(5);
  });

  it.each(ROLE_CREDENTIALS)('authenticates $role with $login and returns its session', async ({ login, password, role }) => {
    const { token, role: returnedRole } = await api.login({ login, password });
    setAuthToken(token);
    expect(returnedRole).toBe(role);

    const session = await api.session();
    expect(session.role.base).toBe(role);
    expect(session.user.login).toBe(login);
    expect(session.pages.length).toBeGreaterThan(0);

    await api.logout();
    setAuthToken(null);
  });

  it('forbids switching roles or users over HTTP', async () => {
    const { token } = await api.login({ login: 'admin', password: 'admin' });
    setAuthToken(token);

    await expect(fetch('/api/me/switch-role', { method: 'POST', body: JSON.stringify({ roleId: 'outreach' }) }).then((r) => r.status)).resolves.toBe(403);
    await expect(fetch('/api/me/switch-user', { method: 'POST', body: JSON.stringify({ userId: 'user-outreach' }) }).then((r) => r.status)).resolves.toBe(403);

    const session = await api.session();
    expect(session.role.base).toBe('admin');
  });

  it('allows admin to read roles and revokes access on logout', async () => {
    const { token } = await api.login({ login: 'admin', password: 'admin' });
    setAuthToken(token);

    const roles = await api.adminRoles();
    expect(roles.length).toBeGreaterThanOrEqual(8);

    await api.logout();
    setAuthToken(null);
    await expect(api.session()).rejects.toBeInstanceOf(ApiError);
    await expect(api.session()).rejects.toMatchObject({ status: 401 });
  });
});
