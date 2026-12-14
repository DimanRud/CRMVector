import { describe, expect, it } from 'vitest';
import { api, ApiError } from '@/lib/api';
import { DEMO_TODAY } from '@/lib/utils';

describe('REST API via MSW', () => {
  it('loads session, filters clients, and enforces duplicate UIK over HTTP', async () => {
    const session = await api.session();
    expect(session.role.base).toBe('outreach');

    const page = await api.clients({ page: 1, per: 5, sort: 'uik', dir: 'asc' });
    expect(page.items).toHaveLength(5);
    expect(page.total).toBeGreaterThan(5);

    await expect(
      api.createClient({ uik: page.items[0]!.uik, projects: [{ code: 'hiv_testing', enrolled: DEMO_TODAY, excluded: null }] }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('switches roles and applies field-level grants to test projections', async () => {
    const admin = await api.switchRole('admin');
    expect(admin.role.base).toBe('admin');

    await api.setFieldGrant('outreach', 'client', 'age', 'none');
    const outreach = await api.switchRole('outreach');
    expect(outreach.grants.client?.age).toBeUndefined();

    const clients = await api.clients({ per: 1 });
    expect(clients.items[0]).not.toHaveProperty('age');

    await api.switchRole('admin');
    await api.setFieldGrant('outreach', 'client', 'age', 'write');
    await api.switchRole('outreach');
    const restored = await api.clients({ per: 1 });
    expect(restored.items[0]).toHaveProperty('age');
  });

  it('returns 403 when psychologist tries to create a clinical test', async () => {
    await api.switchRole('psych');
    await expect(api.createTest({ cid: 'c1', kind: 'hiv', date: DEMO_TODAY, result: 'negative', repeat: false, window: false, inst: null, comment: 'x' })).rejects.toBeInstanceOf(ApiError);
    await api.switchRole('outreach');
  });
});
