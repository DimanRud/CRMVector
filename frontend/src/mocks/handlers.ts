import { http, HttpResponse } from 'msw';
import type { ClientFilters, GrantForm, GrantLevel, WorkKind } from '@/types/domain';
import type { CrmEngine } from './engine';

export function createHandlers(engine: CrmEngine) {
  const respond = <T>(fn: () => T) => {
    try {
      return HttpResponse.json(fn() as never);
    } catch (e) {
      const err = e as Error & { status?: number };
      return HttpResponse.json({ message: err.message || 'Ошибка сервера' }, { status: err.status ?? 500 });
    }
  };

  const run = <T>(request: Request, fn: () => T) =>
    respond(() => {
      const header = request.headers.get('Authorization');
      engine.requireAuth(header?.startsWith('Bearer ') ? header.slice(7).trim() : null);
      return fn();
    });

  return [
    http.post('/api/auth/login', async ({ request }) => {
      const { login, password } = (await request.json()) as { login: string; password: string };
      return respond(() => engine.login(login, password));
    }),
    http.post('/api/auth/logout', () => {
      engine.logout();
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('/api/me/session', ({ request }) => run(request, () => engine.getSession())),
    http.post('/api/me/switch-role', () =>
      HttpResponse.json({ message: 'Переключение роли недоступно' }, { status: 403 }),
    ),
    http.post('/api/me/switch-user', () =>
      HttpResponse.json({ message: 'Переключение сотрудника недоступно' }, { status: 403 }),
    ),
    http.get('/api/me/grants', ({ request }) => run(request, () => engine.getSession().grants)),
    http.get('/api/fields', ({ request }) => run(request, () => engine.getFields())),
    http.get('/api/institutions', ({ request }) => run(request, () => engine.getInstitutions())),
    http.get('/api/projects', ({ request }) => run(request, () => engine.getProjects())),
    http.get('/api/stats/summary', ({ request }) => run(request, () => engine.getDashboard())),
    http.get('/api/stats/projects', ({ request }) => run(request, () => engine.projectSummary())),

    http.get('/api/clients', ({ request }) => {
      const url = new URL(request.url);
      const filters: ClientFilters = {
        q: url.searchParams.get('q') ?? undefined,
        project: url.searchParams.get('project') ?? undefined,
        inst: url.searchParams.get('inst') ?? undefined,
        status: url.searchParams.get('status') ?? undefined,
        sort: (url.searchParams.get('sort') as ClientFilters['sort']) ?? undefined,
        dir: (url.searchParams.get('dir') as ClientFilters['dir']) ?? undefined,
        page: url.searchParams.has('page') ? Number(url.searchParams.get('page')) : undefined,
        per: url.searchParams.has('per') ? Number(url.searchParams.get('per')) : undefined,
      };
      return run(request, () => engine.getClients(filters));
    }),
    http.get('/api/clients/check-uik', ({ request }) => {
      const uik = new URL(request.url).searchParams.get('uik') ?? '';
      return run(request, () => engine.checkUik(uik));
    }),
    http.post('/api/clients', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.createClient(body));
    }),
    http.post('/api/clients/bulk-project', async ({ request }) => {
      const { ids, code } = (await request.json()) as { ids: string[]; code: string };
      return run(request, () => engine.changeProjects(ids, code));
    }),
    http.get('/api/clients/:id', ({ params, request }) => run(request, () => engine.getClient(String(params.id)))),

    http.get('/api/events', ({ request }) => run(request, () => engine.getEvents())),
    http.post('/api/events', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.createEvent(body));
    }),

    http.get('/api/tests', ({ request }) => {
      const url = new URL(request.url);
      return run(request, () => engine.getTests(url.searchParams.get('kind') ?? undefined, url.searchParams.get('q') ?? undefined));
    }),
    http.post('/api/tests', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.createTest(body));
    }),
    http.post('/api/tests/:id/reveal', ({ params, request }) => run(request, () => engine.revealTest(String(params.id)))),

    http.get('/api/followups', ({ request }) => run(request, () => engine.getFollowups())),
    http.post('/api/followups', async ({ request }) => {
      const body = (await request.json()) as { followup: never; planned: string | null };
      return run(request, () => engine.createFollowup(body.followup, body.planned));
    }),

    http.get('/api/support-cases', ({ request }) => run(request, () => engine.getCases())),
    http.post('/api/support-cases', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.supportDecision(body));
    }),
    http.post('/api/support-cases/:id/milestones', async ({ params, request }) => {
      const { key, date } = (await request.json()) as { key: string; date: string };
      return run(request, () => engine.addMilestone(String(params.id), key, date));
    }),
    http.post('/api/support-cases/:id/decision', async ({ params, request }) => {
      const { decision } = (await request.json()) as { decision: 'closed' | 'risk' };
      return run(request, () => engine.reviewCase(String(params.id), decision));
    }),

    http.get('/api/corrections', ({ request }) => run(request, () => engine.getCorrections())),
    http.post('/api/corrections', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.requestCorrection(body));
    }),
    http.post('/api/corrections/:id/decision', async ({ params, request }) => {
      const { decision, note } = (await request.json()) as { decision: 'approved' | 'rejected'; note: string };
      return run(request, () => engine.decideCorrection(String(params.id), decision, note));
    }),

    http.get('/api/tasks', ({ request }) => run(request, () => engine.getTasks())),
    http.post('/api/tasks', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.createTask(body));
    }),
    http.post('/api/tasks/assign', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.assignTask(body));
    }),
    http.patch('/api/tasks/:id', async ({ params, request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.updateTask(String(params.id), body));
    }),
    http.post('/api/tasks/:id/complete', ({ params, request }) => run(request, () => engine.completeTask(String(params.id)))),
    http.post('/api/tasks/:id/comments', async ({ params, request }) => {
      const { text } = (await request.json()) as { text: string };
      return run(request, () => engine.commentTask(String(params.id), text));
    }),

    http.get('/api/kits', ({ request }) => run(request, () => engine.getKits())),
    http.post('/api/kits/issues', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.issueKit(body));
    }),

    http.get('/api/skills', ({ request }) => run(request, () => engine.getSkills())),
    http.put('/api/skills', async ({ request }) => {
      const { skill, status, note } = (await request.json()) as { skill: string; status: 'planned' | 'learning' | 'ready'; note: string };
      return run(request, () => engine.setSkill(skill, status, note));
    }),

    http.get('/api/worklog', ({ request }) => {
      const url = new URL(request.url);
      return run(request, () => engine.getWorklog(url.searchParams.get('month') ?? undefined, url.searchParams.get('all') === 'true'));
    }),

    http.get('/api/role-records/:kind', ({ params, request }) => run(request, () => engine.listRoleRecords(String(params.kind)))),
    http.post('/api/trips', async ({ request }) => {
      const { trip, id } = (await request.json()) as { trip: never; id?: string };
      return run(request, () => engine.saveTrip(trip, id));
    }),
    http.post('/api/trips/:id/report', async ({ params, request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.reportTrip(String(params.id), body));
    }),
    http.post('/api/trips/:id/review', async ({ params, request }) => {
      const { approved, note } = (await request.json()) as { approved: boolean; note: string };
      return run(request, () => engine.reviewTrip(String(params.id), approved, note));
    }),
    http.post('/api/appointments', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.createAppointment(body));
    }),
    http.post('/api/consultations', async ({ request }) => {
      const { consultation, id } = (await request.json()) as { consultation: never; id?: string };
      return run(request, () => engine.saveConsultation(consultation, id));
    }),

    http.get('/api/inventory', ({ request }) => run(request, () => engine.getInventory())),
    http.post('/api/supplies', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.addSupply(body));
    }),
    http.post('/api/supplies/:id/cancel', async ({ params, request }) => {
      const { kind } = (await request.json()) as { kind: 'kit' | 'good' };
      return run(request, () => engine.cancelSupply(kind, String(params.id)));
    }),
    http.post('/api/assemblies', async ({ request }) => {
      const { kit, quantity } = (await request.json()) as { kit: string; quantity: number };
      return run(request, () => engine.assembleKit(kit, quantity));
    }),
    http.post('/api/kits/catalog', async ({ request }) => {
      const { kit, id } = (await request.json()) as { kit: never; id?: string };
      return run(request, () => engine.saveKit(kit, id));
    }),
    http.post('/api/goods', async ({ request }) => {
      const { name, unit } = (await request.json()) as { name: string; unit: string };
      return run(request, () => engine.saveGood(name, unit));
    }),

    http.get('/api/rates', ({ request }) => run(request, () => engine.getRates())),
    http.put('/api/rates', async ({ request }) => {
      const body = (await request.json()) as { project: string; kind: WorkKind; rate: number; unit?: string };
      return run(request, () => engine.setRate(body));
    }),
    http.post('/api/worklog', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.addLabor(body));
    }),
    http.post('/api/contacts', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.saveContact(body));
    }),

    http.post('/api/projects', async ({ request }) => {
      const { project, id } = (await request.json()) as { project: never; id?: string };
      return run(request, () => engine.saveProject(project, id));
    }),
    http.get('/api/team', ({ request }) => run(request, () => engine.getTeam())),
    http.post('/api/team', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.saveUser(body));
    }),

    http.get('/api/admin/roles', ({ request }) => run(request, () => engine.getRoles())),
    http.post('/api/admin/roles', async ({ request }) => {
      const { role, id } = (await request.json()) as { role: never; id?: string };
      return run(request, () => engine.saveRole(role, id));
    }),
    http.get('/api/admin/roles/:id/grants', ({ params, request }) => run(request, () => engine.getRoleGrants(String(params.id)))),
    http.put('/api/admin/grants', async ({ request }) => {
      const { roleId, form, key, level } = (await request.json()) as { roleId: string; form: GrantForm; key: string; level: GrantLevel };
      return run(request, () => engine.setFieldGrant(roleId, form, key, level));
    }),
    http.put('/api/admin/capabilities', async ({ request }) => {
      const { roleId, permission, enabled } = (await request.json()) as { roleId: string; permission: string; enabled: boolean };
      return run(request, () => engine.setRoleCapability(roleId, permission, enabled));
    }),
    http.post('/api/admin/assets', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.saveAsset(body));
    }),
    http.post('/api/admin/tokens', async ({ request }) => {
      const { name } = (await request.json()) as { name: string };
      return run(request, () => engine.createToken(name));
    }),
    http.post('/api/admin/tokens/:id/revoke', ({ params, request }) => run(request, () => engine.revokeToken(String(params.id)))),

    http.get('/api/leads', ({ request }) => run(request, () => engine.listRoleRecords('leads'))),
    http.post('/api/leads', async ({ request }) => {
      const { lead, id } = (await request.json()) as { lead: never; id?: string };
      return run(request, () => engine.saveLead(lead, id));
    }),
    http.post('/api/donations', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.addDonation(body));
    }),
    http.post('/api/campaigns', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(request, () => engine.saveCampaign(body));
    }),
    http.get('/api/campaigns/:id/recipients', ({ params, request }) => run(request, () => engine.campaignRecipients(String(params.id)))),
    http.post('/api/campaigns/:id/send', ({ params, request }) => run(request, () => engine.simulateCampaign(String(params.id)))),
    http.get('/api/fundraising/summary', ({ request }) => run(request, () => engine.fundSummary())),

    http.get('/api/reports', ({ request }) => {
      const format = (new URL(request.url).searchParams.get('format') || 'json') as 'json' | 'csv' | 'xml';
      return run(request, () => engine.exportReport(format));
    }),
  ];
}
