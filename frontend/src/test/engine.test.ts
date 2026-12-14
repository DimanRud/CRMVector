import { describe, expect, it } from 'vitest';
import { DEMO_TODAY, serializeReport } from '@/lib/utils';
import { CrmEngine, DomainError } from '@/mocks/engine';

describe('CrmEngine business rules', () => {
  it('scopes clients to assigned projects and strips fields without read grants', () => {
    const engine = new CrmEngine();
    engine.switchRole('coord');
    const coordClients = engine.getClients({ per: 100 });
    expect(coordClients.total).toBeGreaterThan(0);
    expect(coordClients.items.every((c) => c.projects.every((p) => ['hiv_testing', 'support'].includes(p.code)))).toBe(true);

    engine.switchRole('psych');
    const psychClients = engine.getClients({ per: 100 }).items;
    expect(psychClients.length).toBeGreaterThan(0);
    expect(psychClients[0]).not.toHaveProperty('citizenship');
    expect(psychClients[0]).not.toHaveProperty('social');
    expect(engine.getTests()).toEqual([]);
  });

  it('hides clients from non-clinical roles (warehouse, director, fund)', () => {
    const engine = new CrmEngine();
    for (const role of ['warehouse', 'director', 'fund']) {
      engine.switchRole(role);
      expect(engine.getClients().items).toEqual([]);
      expect(() => engine.createTest({} as never)).toThrow(DomainError);
    }
  });

  it('enforces global case-insensitive UIK uniqueness and validates rehab UFIC rule', () => {
    const engine = new CrmEngine();
    expect(engine.checkUik('  уик-0001 ').duplicate).toBe(true);
    expect(() =>
      engine.createClient({ uik: 'УИК-0001', projects: [{ code: 'hiv_testing', enrolled: DEMO_TODAY, excluded: null }] }),
    ).toThrow(/уже используется/);
    expect(() =>
      engine.createClient({
        uik: 'NEW-REHAB-1',
        inst: 'ik7',
        projects: [{ code: 'rehab_squad', enrolled: DEMO_TODAY, excluded: null }],
      }),
    ).toThrow(/УФИЦ/);

    const created = engine.createClient({
      uik: '  new-rehab-1 ',
      inst: 'uf1',
      age: 30,
      extra: { phone: '+70000000000' },
      projects: [{ code: 'rehab_squad', enrolled: DEMO_TODAY, excluded: null }],
    });
    expect(created.uik).toBe('new-rehab-1');
    expect(created.age).toBe(30);
  });

  it('validates tests, requires comment, and audits result reveal', () => {
    const engine = new CrmEngine();
    const client = engine.getClients({ project: 'hiv_testing' }).items[0]!;
    expect(() => engine.createTest({ cid: client.id, kind: 'hiv', date: DEMO_TODAY, result: 'positive', repeat: false, window: false, inst: null, comment: '  ' })).toThrow(/комментарий/i);

    const test = engine.createTest({ cid: client.id, kind: 'hiv', date: DEMO_TODAY, result: 'positive', repeat: false, window: true, inst: 'uf1', comment: 'Экспресс-тест' });
    expect(test.result).toBe('positive');

    const auditBefore = engine.state.audit.length;
    const revealed = engine.revealTest(test.id);
    expect(revealed.result).toBe('positive');
    expect(engine.state.audit.length).toBeGreaterThan(auditBefore);
    expect(engine.getClient(client.id).history.some((h) => h.text === 'Открыт результат теста')).toBe(true);
  });

  it('runs support flow through milestones and allows closure only by project manager', () => {
    const engine = new CrmEngine();
    const client = engine.getClients({ project: 'hiv_testing' }).items[0]!;
    const test = engine.createTest({ cid: client.id, kind: 'hiv', date: DEMO_TODAY, result: 'positive', repeat: false, window: false, inst: null, comment: 'Первичный' });
    const supportCase = engine.supportDecision({ cid: client.id, testId: test.id, decision: 'accepted', date: DEMO_TODAY });
    expect(supportCase.stages).toHaveLength(1);
    expect(engine.getClient(client.id).client.planned).toBe('2026-10-27');

    expect(() => engine.addMilestone(supportCase.id, 'therapy', DEMO_TODAY)).toThrow(/порядок этапов/);
    engine.addMilestone(supportCase.id, 'center', DEMO_TODAY);
    engine.addMilestone(supportCase.id, 'registered', DEMO_TODAY);
    engine.addMilestone(supportCase.id, 'therapy', DEMO_TODAY);
    engine.addMilestone(supportCase.id, 'suppressed', DEMO_TODAY);

    expect(() => engine.reviewCase(supportCase.id, 'closed')).toThrow(/не разрешено|недоступно/i);
    engine.switchRole('pm');
    const reviewed = engine.reviewCase(supportCase.id, 'closed');
    expect(reviewed.status).toBe('closed');
    expect(engine.getClient(client.id).client.planned).toBeNull();
  });

  it('allows only project manager to approve corrections and rejects stale overwrites', () => {
    const engine = new CrmEngine();
    const client = engine.getClients().items[0]!;
    const q = engine.requestCorrection({ entity: 'client', targetId: client.id, field: 'age', value: 44, reason: 'Опечатка' });
    expect(engine.getClient(client.id).client.age).not.toBe(44);

    expect(() => engine.decideCorrection(q.id, 'approved', 'Сам одобрил')).toThrow(DomainError);
    engine.switchRole('coord');
    expect(() => engine.decideCorrection(q.id, 'approved', 'Координатор')).toThrow(DomainError);

    engine.switchUser('user-outreach');
    const c = engine.state.clients.find((x) => x.id === client.id)!;
    c.age = 50;
    engine.switchRole('pm');
    expect(() => engine.decideCorrection(q.id, 'approved', 'Одобрено')).toThrow(/Исходные данные изменились/);
  });

  it('counts completed tasks once and keeps warehouse stock consistent', () => {
    const engine = new CrmEngine();
    const client = engine.getClients().items[0]!;
    const task = engine.createTask({ title: 'Позвонить', project: 'hiv_testing', cid: client.id, type: 'contact', due: DEMO_TODAY });
    engine.completeTask(task.id);
    expect(() => engine.completeTask(task.id)).toThrow(/уже завершена/);
    expect(engine.state.work.filter((w) => w.source === task.id)).toHaveLength(1);

    engine.switchRole('warehouse');
    const before = engine.kitStock('prevention');
    engine.addSupply({ kind: 'kit', item: 'prevention', quantity: 5, supplier: 'Демо', date: DEMO_TODAY });
    engine.assembleKit('prevention', 2);
    expect(engine.kitStock('prevention')).toBe(before + 7);

    engine.switchRole('outreach');
    const supportClient = engine.getClients({ project: 'hiv_testing' }).items[0]!;
    engine.issueKit({ cid: supportClient.id, project: 'hiv_testing', kit: 'prevention', quantity: before + 7, date: DEMO_TODAY });
    expect(engine.kitStock('prevention')).toBe(0);
    expect(() => engine.issueKit({ cid: supportClient.id, project: 'hiv_testing', kit: 'prevention', quantity: 1, date: DEMO_TODAY })).toThrow(/Недостаточно наборов/);
  });

  it('keeps psychological notes private and gates campaigns by donor consent', () => {
    const engine = new CrmEngine();
    engine.switchRole('coord');
    engine.createAppointment({ project: 'hiv_testing', cid: engine.state.clients[0]!.id, title: 'Консультация', type: 'consultation', assignee: 'Психолог И.', date: DEMO_TODAY, time: '10:00' });
    engine.switchRole('psych');
    engine.saveConsultation({ cid: engine.state.clients[0]!.id, project: 'hiv_testing', date: DEMO_TODAY, request: 'СЕКРЕТНЫЙ ЗАПРОС', diagnostics: '', questionnaires: '', comment: 'ПРИВАТНО', score: 7, status: 'completed', appointment: null });
    engine.switchRole('coord');
    expect(() => engine.listRoleRecords('consultations')).toThrow(DomainError);
    expect(JSON.stringify(engine.exportReport('json')).includes('СЕКРЕТНЫЙ')).toBe(false);

    engine.switchRole('fund');
    const lead = engine.saveLead({ name: 'Донор', type: 'company', stage: 'proposal', email: 'donor@example.org', phone: '', consent: true, note: '' });
    engine.saveLead({ name: 'Без согласия', type: 'company', stage: 'new', email: 'no@example.org', phone: '', consent: false, note: '' });
    engine.addDonation({ lead: lead.id, project: 'support', amount: 5000, date: DEMO_TODAY, note: '' });
    const campaign = engine.saveCampaign({ title: 'Отчёт', body: 'Текст', segment: 'company' });
    expect(engine.campaignRecipients(campaign.id)).toHaveLength(1);
    expect(engine.fundSummary().total).toBe(5000);
  });

  it('serializes CSV with BOM and formula injection protection', () => {
    const csv = serializeReport({ projects: [{ name: '=1+1', count: 2 }] }, 'csv');
    expect(csv.content.startsWith('\ufeff')).toBe(true);
    expect(csv.content).toContain("'=1+1");
  });
});
