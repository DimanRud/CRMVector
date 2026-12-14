import { http, HttpResponse } from 'msw';
import type { ClientFilters, GrantForm, GrantLevel, WorkKind } from '@/types/domain';
import { CrmEngine, DomainError } from './engine';

export function createHandlers(engine: CrmEngine) {
  const run = <T>(fn: () => T) => {
    try {
      return HttpResponse.json(fn() as never);
    } catch (e) {
      const err = e as Error & { status?: number };
      return HttpResponse.json({ message: err.message || 'Ошибка сервера' }, { status: err.status ?? 500 });
    }
  };

  return [
    http.get('/api/me/session', () => run(() => engine.getSession())),
    http.post('/api/me/switch-role', async ({ request }) => {
      const { roleId } = (await request.json()) as { roleId: string };
      return run(() => engine.switchRole(roleId));
    }),
    http.post('/api/me/switch-user', async ({ request }) => {
      const { userId } = (await request.json()) as { userId: string };
      return run(() => engine.switchUser(userId));
    }),
    http.get('/api/me/grants', () => run(() => engine.getSession().grants)),
    http.get('/api/fields', () => run(() => engine.getFields())),
    http.get('/api/institutions', () => run(() => engine.getInstitutions())),
    http.get('/api/projects', () => run(() => engine.getProjects())),
    http.get('/api/stats/summary', () => run(() => engine.getDashboard())),
    http.get('/api/stats/projects', () => run(() => engine.projectSummary())),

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
      return run(() => engine.getClients(filters));
    }),
    http.get('/api/clients/check-uik', ({ request }) => {
      const uik = new URL(request.url).searchParams.get('uik') ?? '';
      return run(() => engine.checkUik(uik));
    }),
    http.post('/api/clients', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.createClient(body));
    }),
    http.post('/api/clients/bulk-project', async ({ request }) => {
      const { ids, code } = (await request.json()) as { ids: string[]; code: string };
      return run(() => engine.changeProjects(ids, code));
    }),
    http.get('/api/clients/:id', ({ params }) => run(() => engine.getClient(String(params.id)))),

    http.get('/api/events', () => run(() => engine.getEvents())),
    http.post('/api/events', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.createEvent(body));
    }),

    http.get('/api/tests', ({ request }) => {
      const url = new URL(request.url);
      return run(() => engine.getTests(url.searchParams.get('kind') ?? undefined, url.searchParams.get('q') ?? undefined));
    }),
    http.post('/api/tests', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.createTest(body));
    }),
    http.post('/api/tests/:id/reveal', ({ params }) => run(() => engine.revealTest(String(params.id)))),

    http.get('/api/followups', () => run(() => engine.getFollowups())),
    http.post('/api/followups', async ({ request }) => {
      const body = (await request.json()) as { followup: never; planned: string | null };
      return run(() => engine.createFollowup(body.followup, body.planned));
    }),

    http.get('/api/support-cases', () => run(() => engine.getCases())),
    http.post('/api/support-cases', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.supportDecision(body));
    }),
    http.post('/api/support-cases/:id/milestones', async ({ params, request }) => {
      const { key, date } = (await request.json()) as { key: string; date: string };
      return run(() => engine.addMilestone(String(params.id), key, date));
    }),
    http.post('/api/support-cases/:id/decision', async ({ params, request }) => {
      const { decision } = (await request.json()) as { decision: 'closed' | 'risk' };
      return run(() => engine.reviewCase(String(params.id), decision));
    }),

    http.get('/api/corrections', () => run(() => engine.getCorrections())),
    http.post('/api/corrections', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.requestCorrection(body));
    }),
    http.post('/api/corrections/:id/decision', async ({ params, request }) => {
      const { decision, note } = (await request.json()) as { decision: 'approved' | 'rejected'; note: string };
      return run(() => engine.decideCorrection(String(params.id), decision, note));
    }),

    http.get('/api/tasks', () => run(() => engine.getTasks())),
    http.post('/api/tasks', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.createTask(body));
    }),
    http.post('/api/tasks/assign', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.assignTask(body));
    }),
    http.patch('/api/tasks/:id', async ({ params, request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.updateTask(String(params.id), body));
    }),
    http.post('/api/tasks/:id/complete', ({ params }) => run(() => engine.completeTask(String(params.id)))),
    http.post('/api/tasks/:id/comments', async ({ params, request }) => {
      const { text } = (await request.json()) as { text: string };
      return run(() => engine.commentTask(String(params.id), text));
    }),

    http.get('/api/kits', () => run(() => engine.getKits())),
    http.post('/api/kits/issues', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.issueKit(body));
    }),

    http.get('/api/skills', () => run(() => engine.getSkills())),
    http.put('/api/skills', async ({ request }) => {
      const { skill, status, note } = (await request.json()) as { skill: string; status: 'planned' | 'learning' | 'ready'; note: string };
      return run(() => engine.setSkill(skill, status, note));
    }),

    http.get('/api/worklog', ({ request }) => {
      const url = new URL(request.url);
      return run(() => engine.getWorklog(url.searchParams.get('month') ?? undefined, url.searchParams.get('all') === 'true'));
    }),

    http.get('/api/role-records/:kind', ({ params }) => run(() => engine.listRoleRecords(String(params.kind)))),
    http.post('/api/trips', async ({ request }) => {
      const { trip, id } = (await request.json()) as { trip: never; id?: string };
      return run(() => engine.saveTrip(trip, id));
    }),
    http.post('/api/trips/:id/report', async ({ params, request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.reportTrip(String(params.id), body));
    }),
    http.post('/api/trips/:id/review', async ({ params, request }) => {
      const { approved, note } = (await request.json()) as { approved: boolean; note: string };
      return run(() => engine.reviewTrip(String(params.id), approved, note));
    }),
    http.post('/api/appointments', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.createAppointment(body));
    }),
    http.post('/api/consultations', async ({ request }) => {
      const { consultation, id } = (await request.json()) as { consultation: never; id?: string };
      return run(() => engine.saveConsultation(consultation, id));
    }),

    http.get('/api/inventory', () => run(() => engine.getInventory())),
    http.post('/api/supplies', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.addSupply(body));
    }),
    http.post('/api/supplies/:id/cancel', async ({ params, request }) => {
      const { kind } = (await request.json()) as { kind: 'kit' | 'good' };
      return run(() => engine.cancelSupply(kind, String(params.id)));
    }),
    http.post('/api/assemblies', async ({ request }) => {
      const { kit, quantity } = (await request.json()) as { kit: string; quantity: number };
      return run(() => engine.assembleKit(kit, quantity));
    }),
    http.post('/api/kits/catalog', async ({ request }) => {
      const { kit, id } = (await request.json()) as { kit: never; id?: string };
      return run(() => engine.saveKit(kit, id));
    }),
    http.post('/api/goods', async ({ request }) => {
      const { name, unit } = (await request.json()) as { name: string; unit: string };
      return run(() => engine.saveGood(name, unit));
    }),

    http.get('/api/rates', () => run(() => engine.getRates())),
    http.put('/api/rates', async ({ request }) => {
      const body = (await request.json()) as { project: string; kind: WorkKind; rate: number; unit?: string };
      return run(() => engine.setRate(body));
    }),
    http.post('/api/worklog', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.addLabor(body));
    }),
    http.post('/api/contacts', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.saveContact(body));
    }),

    http.post('/api/projects', async ({ request }) => {
      const { project, id } = (await request.json()) as { project: never; id?: string };
      return run(() => engine.saveProject(project, id));
    }),
    http.get('/api/team', () => run(() => engine.getTeam())),
    http.post('/api/team', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.saveUser(body));
    }),

    http.get('/api/admin/roles', () => run(() => engine.getRoles())),
    http.post('/api/admin/roles', async ({ request }) => {
      const { role, id } = (await request.json()) as { role: never; id?: string };
      return run(() => engine.saveRole(role, id));
    }),
    http.get('/api/admin/roles/:id/grants', ({ params }) => run(() => engine.getRoleGrants(String(params.id)))),
    http.put('/api/admin/grants', async ({ request }) => {
      const { roleId, form, key, level } = (await request.json()) as { roleId: string; form: GrantForm; key: string; level: GrantLevel };
      return run(() => engine.setFieldGrant(roleId, form, key, level));
    }),
    http.put('/api/admin/capabilities', async ({ request }) => {
      const { roleId, permission, enabled } = (await request.json()) as { roleId: string; permission: string; enabled: boolean };
      return run(() => engine.setRoleCapability(roleId, permission, enabled));
    }),
    http.post('/api/admin/assets', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.saveAsset(body));
    }),
    http.post('/api/admin/tokens', async ({ request }) => {
      const { name } = (await request.json()) as { name: string };
      return run(() => engine.createToken(name));
    }),
    http.post('/api/admin/tokens/:id/revoke', ({ params }) => run(() => engine.revokeToken(String(params.id)))),

    http.get('/api/leads', () => run(() => engine.listRoleRecords('leads'))),
    http.post('/api/leads', async ({ request }) => {
      const { lead, id } = (await request.json()) as { lead: never; id?: string };
      return run(() => engine.saveLead(lead, id));
    }),
    http.post('/api/donations', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.addDonation(body));
    }),
    http.post('/api/campaigns', async ({ request }) => {
      const body = (await request.json()) as never;
      return run(() => engine.saveCampaign(body));
    }),
    http.get('/api/campaigns/:id/recipients', ({ params }) => run(() => engine.campaignRecipients(String(params.id)))),
    http.post('/api/campaigns/:id/send', ({ params }) => run(() => engine.simulateCampaign(String(params.id)))),
    http.get('/api/fundraising/summary', () => run(() => engine.fundSummary())),

    http.get('/api/reports', ({ request }) => {
      const format = (new URL(request.url).searchParams.get('format') || 'json') as 'json' | 'csv' | 'xml';
      try {
        return HttpResponse.json(engine.exportReport(format));
      } catch (e) {
        const err = e as DomainError;
        return HttpResponse.json({ message: err.message }, { status: err.status ?? 500 });
      }
    }),
  ];
}
