import { addDaysIso, DEMO_TODAY, serializeReport } from '@/lib/utils';
import { ROLE_CREDENTIALS } from './credentials';
import type {
  Campaign,
  Client,
  ClientFilters,
  Consultation,
  CorrectionRequest,
  CrmEvent,
  DashboardSummary,
  Donation,
  FieldDefinition,
  FieldGrants,
  FollowUp,
  GrantForm,
  GrantLevel,
  HistoryEntry,
  HivTest,
  KitIssue,
  Lead,
  Paginated,
  Project,
  ProjectSummary,
  RoleBase,
  SessionInfo,
  SkillRecord,
  SupportCase,
  Task,
  Trip,
  UserProfile,
  WorkKind,
} from '@/types/domain';
import {
  createSeedState,
  DEFAULT_RATES,
  FIELD_DEFINITIONS,
  FU_RESULTS,
  FU_TYPES,
  INSTITUTIONS,
  INST_REQUIRED,
  ROLE_DEFINITIONS,
  STAGES,
  TASK_TYPES,
  TEST_KINDS,
  TEST_RESULTS,
} from './seed';
import { clone, type CrmState, type StorageLike } from './state';

export class DomainError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

const MANAGER_BASES: RoleBase[] = ['coord', 'pm', 'director', 'admin'];
const CLINICAL_BASES: RoleBase[] = ['outreach', 'coord', 'pm', 'psych', 'admin'];
const STORAGE_KEY = 'crm-nko-react-v1';
const AUTH_STORAGE_KEY = 'crm-nko-mock-auth';

export class CrmEngine {
  state: CrmState;
  userId: string;
  private storage?: StorageLike;
  private blockedReason: string | null = null;
  private authUserId: string | null = null;
  private authToken: string | null = null;

  constructor(storage?: StorageLike, seedFactory: () => CrmState = createSeedState) {
    this.storage = storage;
    let loaded: CrmState | null = null;
    if (storage) {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { version: number; state: CrmState };
          if (parsed.version !== 1 || !Array.isArray(parsed.state?.clients)) throw new Error('Неизвестная версия хранилища');
          loaded = parsed.state;
        }
      } catch (e) {
        this.blockedReason = 'Хранилище повреждено: ' + (e as Error).message + '. Запись заблокирована.';
      }
    }
    this.state = loaded ?? seedFactory();
    this.recomputeAll();
    const savedProfile = storage?.getItem('crm-nko-demo-profile');
    const initialUser =
      (savedProfile ? this.state.users.find((u) => u.id === savedProfile && u.active) : undefined) ??
      this.state.users.find((u) => u.role === 'outreach' && u.active) ??
      this.state.users[0]!;
    this.userId = initialUser.id;
    try {
      const rawAuth = storage?.getItem(AUTH_STORAGE_KEY);
      if (rawAuth) {
        const parsedAuth = JSON.parse(rawAuth) as { token?: string; userId?: string };
        const authUser = parsedAuth.userId ? this.state.users.find((u) => u.id === parsedAuth.userId && u.active) : undefined;
        if (parsedAuth.token && authUser) {
          this.authToken = parsedAuth.token;
          this.authUserId = authUser.id;
          this.userId = authUser.id;
        }
      }
    } catch {
      storage?.removeItem?.(AUTH_STORAGE_KEY);
    }
  }

  private assert(cond: unknown, message: string, status = 400): asserts cond {
    if (!cond) throw new DomainError(message, status);
  }

  private uid(prefix: string) {
    return prefix + (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
  }

  private persist() {
    if (this.storage && !this.blockedReason) {
      this.storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state: this.state }));
    }
  }

  private tx<T>(permission: string | null, fn: () => T): T {
    if (this.blockedReason) throw new DomainError(this.blockedReason, 503);
    if (permission) this.access(permission);
    const backup = clone(this.state);
    try {
      const result = fn();
      this.recomputeAll();
      this.persist();
      return clone(result);
    } catch (e) {
      this.state = backup;
      throw e;
    }
  }

  login(login: string, password: string) {
    const normalized = login.trim();
    const cred = ROLE_CREDENTIALS.find((c) => c.login === normalized && c.password === password);
    this.assert(cred, 'Неверный логин или пароль', 401);
    const user = this.state.users.find((u) => u.role === cred.role && u.active);
    this.assert(user, 'Сотрудник с такой ролью не найден', 403);
    this.userId = user.id;
    this.authUserId = user.id;
    this.authToken = this.uid('tok');
    this.storage?.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: this.authToken, userId: user.id }));
    return { token: this.authToken, role: cred.role };
  }

  logout() {
    this.authUserId = null;
    this.authToken = null;
    this.storage?.removeItem?.(AUTH_STORAGE_KEY);
  }

  requireAuth(token?: string | null) {
    this.assert(Boolean(this.authUserId && this.authToken && token === this.authToken), 'Требуется вход в систему', 401);
    const u = this.state.users.find((u) => u.id === this.authUserId && u.active);
    this.assert(u, 'Профиль отключён', 403);
    this.userId = u.id;
  }

  switchUser(userId: string) {
    const u = this.state.users.find((u) => u.id === userId && u.active);
    this.assert(u, 'Сотрудник недоступен', 404);
    this.userId = u.id;
    this.storage?.setItem('crm-nko-demo-profile', u.id);
    return this.getSession();
  }

  switchRole(roleId: string) {
    const u = this.state.users.find((u) => u.role === roleId && u.active);
    this.assert(u, 'Нет активного сотрудника с такой ролью', 404);
    this.userId = u.id;
    this.storage?.setItem('crm-nko-demo-profile', u.id);
    return this.getSession();
  }

  get user(): UserProfile {
    const u = this.state.users.find((u) => u.id === this.userId && u.active);
    this.assert(u, 'Профиль отключён', 403);
    return u;
  }

  get role() {
    const r = this.state.roles.find((r) => r.id === this.user.role && r.active);
    this.assert(r, 'Роль недоступна', 403);
    return r;
  }

  get base(): RoleBase {
    return this.role.base;
  }

  private scope(): string[] {
    if (['admin', 'director', 'warehouse', 'fund'].includes(this.base)) {
      return this.state.projectCatalog.filter((p) => p.status !== 'archived').map((p) => p.id);
    }
    return this.user.projects;
  }

  private allowed(code: string) {
    return this.scope().includes(code) && this.state.projectCatalog.some((p) => p.id === code);
  }

  private requireProject(code: string) {
    this.assert(this.allowed(code), 'Проект недоступен', 403);
  }

  private clinical() {
    return CLINICAL_BASES.includes(this.base);
  }

  private authorize(permission: string): boolean {
    const ops = this.role.ops;
    if (permission === 'clinicalRead') return this.clinical();
    if (permission === 'review') return this.base === 'pm';
    return ops.includes(permission);
  }

  private access(permission: string) {
    this.assert(this.authorize(permission), 'Действие недоступно для этой роли', 403);
  }

  private fieldGrant(form: GrantForm, key: string): GrantLevel {
    return this.state.grants[this.role.id]?.[form]?.[key] ?? 'none';
  }

  private canRead(form: GrantForm, key: string) {
    const g = this.fieldGrant(form, key);
    return g === 'read' || g === 'write';
  }

  private canWrite(form: GrantForm, key: string) {
    return this.fieldGrant(form, key) === 'write';
  }

  private audit(action: string, object = '') {
    this.state.audit.unshift({
      id: this.uid('audit'),
      at: new Date().toISOString(),
      who: this.user.name,
      role: this.base,
      action,
      object: String(object),
    });
  }

  private history(cid: string, text: string) {
    (this.state.history[cid] ||= []).unshift({ at: new Date().toISOString(), who: this.user.name, text, live: true });
    this.audit(text, cid);
  }

  private validateDate(value: string, label = 'Укажите корректную дату не в будущем') {
    this.assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= DEMO_TODAY, label);
  }

  private activeInProject(c: Client, code: string) {
    return c.projects.some((p) => p.code === code && !p.excluded);
  }

  private accessible(c?: Client): c is Client {
    return this.clinical() && !!c && c.projects.some((p) => this.allowed(p.code) && !p.excluded);
  }

  private requireClient(id: string): Client {
    const c = this.state.clients.find((c) => c.id === id);
    this.assert(this.accessible(c), 'Клиент недоступен в назначенных проектах', 403);
    return c;
  }

  private recomputeClient(c: Client) {
    const dates = [
      c.created,
      ...this.state.events.filter((e) => e.participants.some((p) => p.cid === c.id)).map((e) => e.date),
      ...this.state.tests.filter((t) => t.cid === c.id).map((t) => t.date),
      ...this.state.followups.filter((f) => f.cid === c.id).map((f) => f.date),
    ];
    c.last = dates.sort().at(-1)!;
    if (c.projects.length > 0 && c.projects.every((p) => p.excluded)) c.status = 'excluded';
    else if (c.planned && this.activeInProject(c, 'support') && c.planned < DEMO_TODAY) c.status = 'overdue';
    else c.status = 'active';
  }

  private recomputeAll() {
    this.state.clients.forEach((c) => this.recomputeClient(c));
  }

  private projectClient(c: Client): Client {
    const out = clone(c);
    for (const f of FIELD_DEFINITIONS) {
      if (!this.canRead('client', f.key)) {
        if (f.extra) delete out.extra[f.key];
        else delete (out as unknown as Record<string, unknown>)[f.key];
      }
    }
    out.projects = out.projects.filter((p) => this.allowed(p.code));
    return out;
  }

  private projectTest(t: HivTest): HivTest {
    const out = clone(t);
    if (!this.canRead('hiv_test', 'result')) delete out.result;
    if (!this.canRead('hiv_test', 'comment')) delete out.comment;
    return out;
  }

  private projectFollowup(f: FollowUp): FollowUp {
    const out = clone(f);
    if (!this.canRead('follow_up', 'result')) delete out.result;
    if (!this.canRead('follow_up', 'consent')) delete out.consent;
    return out;
  }

  getSession(): SessionInfo {
    const { password: _p, ...user } = this.user as UserProfile & { password?: string };
    const visibleUsers = this.authUserId ? [this.user] : this.state.users.filter((u) => u.active);
    return clone({
      user,
      role: this.role,
      users: visibleUsers.map((u) => ({ id: u.id, name: u.name, role: u.role, projects: u.projects })),
      projects: this.scope(),
      pages: this.role.pages,
      ops: this.role.ops,
      grants: this.state.grants[this.role.id] ?? {},
    });
  }

  getInstitutions() {
    return clone(INSTITUTIONS);
  }

  getProjects(): Project[] {
    return clone(this.state.projectCatalog.filter((p) => this.allowed(p.id)));
  }

  getFields(): FieldDefinition[] {
    return clone(FIELD_DEFINITIONS);
  }

  getClients(filters: ClientFilters = {}): Paginated<Client> {
    const visible = this.state.clients.filter((c) => this.accessible(c));
    const q = (filters.q ?? '').trim().toLowerCase();
    let list = visible.filter(
      (c) =>
        (!q || c.uik.toLowerCase().includes(q)) &&
        (!filters.project || c.projects.some((p) => p.code === filters.project)) &&
        (!filters.inst || (filters.inst === 'none' ? !c.inst : c.inst === filters.inst)) &&
        (!filters.status || c.status === filters.status),
    );
    const sort = filters.sort ?? 'last';
    const dir = filters.dir === 'desc' ? -1 : 1;
    const instName = (id: string | null) => INSTITUTIONS.find((i) => i.id === id)?.name ?? '';
    list = [...list].sort((a, b) => {
      const va = sort === 'uik' ? a.uik : sort === 'age' ? (a.age ?? -1) : sort === 'inst' ? instName(a.inst) : a.last;
      const vb = sort === 'uik' ? b.uik : sort === 'age' ? (b.age ?? -1) : sort === 'inst' ? instName(b.inst) : b.last;
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });
    const per = Math.min(100, Math.max(1, filters.per ?? 10));
    const pages = Math.max(1, Math.ceil(list.length / per));
    const page = Math.min(pages, Math.max(1, filters.page ?? 1));
    return clone({
      items: list.slice((page - 1) * per, page * per).map((c) => this.projectClient(c)),
      total: list.length,
      page,
      per,
      pages,
    });
  }

  checkUik(uik: string) {
    const normalized = String(uik ?? '').trim().toLowerCase();
    return { duplicate: !!normalized && this.state.clients.some((c) => c.uik.toLowerCase() === normalized) };
  }

  getClient(id: string) {
    const c = this.requireClient(id);
    const evs = this.state.events.filter((e) => e.participants.some((p) => p.cid === id));
    const tst = this.state.tests.filter((t) => t.cid === id);
    const fus = this.state.followups.filter((f) => f.cid === id);
    const cases = this.state.cases.filter((r) => r.cid === id);
    const derived: HistoryEntry[] = [
      { at: c.created, who: 'Система', text: 'Создана карточка клиента' },
      ...tst.map((t) => ({ at: t.date, who: t.by, text: `Внесён тест: ${TEST_KINDS[t.kind]}` })),
      ...evs.map((e) => ({ at: e.date, who: e.staff, text: 'Добавлен в мероприятие' })),
      ...fus.map((f) => ({ at: f.date, who: f.staff, text: this.canRead('follow_up', 'result') && f.result ? `Отмечен контакт сопровождения: ${f.result.toLowerCase()}` : 'Отмечен контакт сопровождения' })),
      ...c.projects.filter((p) => p.excluded).map((p) => ({ at: p.excluded!, who: 'Руководитель М.', text: 'Исключён из проекта' })),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
    return clone({
      client: this.projectClient(c),
      events: evs,
      tests: this.allowed('hiv_testing') ? tst.map((t) => this.projectTest(t)) : [],
      followups: this.allowed('support') ? fus.map((f) => this.projectFollowup(f)) : [],
      cases: this.clinical() ? cases : [],
      history: [...(this.state.history[id] ?? []), ...derived],
    });
  }

  createClient(input: Partial<Client> & { uik: string }) {
    return this.tx('outreach', () => {
      const uik = String(input.uik ?? '').trim();
      this.assert(uik && !/[<>"'&]/.test(uik), 'УИК отсутствует или содержит недопустимые символы');
      this.assert(!this.state.clients.some((c) => c.uik.toLowerCase() === uik.toLowerCase()), 'Такой УИК уже используется. Проверьте данные.', 409);
      const codes = input.projects?.map((p) => p.code) ?? [];
      this.assert(codes.length > 0 && codes.every((code) => this.allowed(code)), 'Выберите назначенные проекты');
      const created = input.created || DEMO_TODAY;
      this.validateDate(created);
      const enrolled = input.projects?.[0]?.enrolled || DEMO_TODAY;
      this.validateDate(enrolled, 'Дата не может быть в будущем.');

      const c: Client = {
        id: this.uid('c'),
        uik,
        sys: Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0') + '…' + Math.floor(Math.random() * 0xfff).toString(16).padStart(3, '0'),
        inst: input.inst || null,
        extra: {},
        projects: codes.map((code) => ({ code, enrolled, excluded: null })),
        created,
        last: created,
        planned: codes.includes('support') ? addDaysIso(DEMO_TODAY, 14) : null,
        status: 'active',
        version: 0,
      };

      for (const field of FIELD_DEFINITIONS) {
        const raw = field.extra ? input.extra?.[field.key] : (input as unknown as Record<string, unknown>)[field.key];
        if (raw === undefined || raw === null || raw === '') {
          this.assert(!field.required, `Обязательное поле: ${field.label}`);
          if (field.key === 'pav') c.pav = 'none';
          continue;
        }
        this.assert(this.canWrite('client', field.key), `Нет права записи поля: ${field.label}`, 403);
        if (field.type === 'number') {
          const n = Number(raw);
          this.assert(Number.isInteger(n) && n >= (field.min ?? 0) && n <= (field.max ?? 120), `Проверьте поле: ${field.label}`);
          (c as unknown as Record<string, unknown>)[field.key] = n;
        } else {
          const s = String(raw);
          if (field.options) this.assert(field.options.some((o) => o.value === s), `Проверьте поле: ${field.label}`);
          this.assert(s.length <= 2000, `Слишком длинное значение: ${field.label}`);
          if (field.extra) c.extra[field.key] = s;
          else (c as unknown as Record<string, unknown>)[field.key] = s;
        }
      }
      for (const k of Object.keys(input.extra ?? {})) {
        this.assert(FIELD_DEFINITIONS.some((f) => f.extra && f.key === k), 'Неизвестное поле анкеты');
      }
      if (codes.includes('rehab_squad')) {
        const inst = INSTITUTIONS.find((i) => i.id === c.inst);
        this.assert(inst?.type === 'ufic', 'Для реабилитационного отряда выберите УФИЦ.');
      }
      this.state.clients.unshift(c);
      this.history(c.id, 'Создана карточка клиента');
      return this.projectClient(c);
    });
  }

  changeProjects(ids: string[], code: string) {
    return this.tx('outreach', () => {
      this.requireProject(code);
      this.assert(code !== 'support', 'Для сопровождения необходимо отдельное согласие клиента');
      this.assert(Array.isArray(ids) && ids.length > 0, 'Выберите клиентов');
      const records = ids.map((id) => this.requireClient(id));
      for (const c of records) {
        const p = c.projects.find((p) => p.code === code);
        if (p) p.excluded = null;
        else c.projects.push({ code, enrolled: DEMO_TODAY, excluded: null });
        c.version++;
        this.history(c.id, 'Добавлен в проект ' + code);
      }
      return records.length;
    });
  }

  getDashboard(): DashboardSummary {
    const visible = this.state.clients.filter((c) => this.accessible(c));
    const supportClients = visible.filter((c) => this.activeInProject(c, 'support') && c.planned);
    const overdue = supportClients.filter((c) => c.planned! < DEMO_TODAY).sort((a, b) => a.planned!.localeCompare(b.planned!));
    const upcoming = supportClients.filter((c) => c.planned! >= DEMO_TODAY).sort((a, b) => a.planned!.localeCompare(b.planned!));
    const in30 = (d: string) => d >= addDaysIso(DEMO_TODAY, -29) && d <= DEMO_TODAY;
    const tests = this.allowed('hiv_testing') ? this.state.tests.filter((t) => visible.some((c) => c.id === t.cid)) : [];
    const events = this.state.events.filter((e) => e.participants.some((p) => visible.some((c) => c.id === p.cid)));
    const entries = [
      ...visible.map((c) => ({ id: 'client:' + c.id, cid: c.id, date: c.created, kind: 'client', title: 'Создана карточка клиента', href: `/clients/${c.id}` })),
      ...tests.map((t) => ({ id: 'test:' + t.id, cid: t.cid, date: t.date, kind: 'test', title: 'Внесён тест', who: t.by, href: `/clients/${t.cid}/tests` })),
      ...this.state.followups
        .filter((f) => visible.some((c) => c.id === f.cid))
        .map((f) => ({ id: 'followup:' + f.id, cid: f.cid, date: f.date, kind: 'followup', title: 'Отмечен контакт сопровождения', who: f.staff, href: `/clients/${f.cid}/followups` })),
      ...events.map((e) => ({ id: 'event:' + e.id, cid: e.participants[0]?.cid, date: e.date, kind: 'event', title: 'Добавлено мероприятие', who: e.staff, href: '/events' })),
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)));
    return clone({
      metrics: {
        clients: visible.length,
        overdue: overdue.length,
        tests: tests.filter((t) => in30(t.date)).length,
        events: events.filter((e) => in30(e.date)).length,
      },
      overdue: overdue.slice(0, 5).map((c) => this.projectClient(c)),
      upcoming: upcoming.slice(0, 5).map((c) => this.projectClient(c)),
      entries: entries.slice(0, 8),
    });
  }

  getEvents() {
    if (this.base === 'psych') return [];
    const visible = this.state.clients.filter((c) => this.accessible(c));
    return clone(
      this.state.events.filter(
        (e) =>
          (e.type !== 'rehab_group' || this.allowed('rehab_squad')) &&
          (e.participants.length ? e.participants.every((p) => visible.some((c) => c.id === p.cid)) : e.staff === this.user.name),
      ),
    );
  }

  createEvent(input: Omit<CrmEvent, 'id'>) {
    return this.tx('outreach', () => {
      this.validateDate(input.date);
      this.assert(Object.keys(INST_REQUIRED).length && input.type in { consultation: 1, lecture: 1, group: 1, patient_school: 1, outreach: 1, rehab_group: 1 }, 'Некорректное мероприятие');
      this.assert(Array.isArray(input.participants), 'Укажите участников');
      const unique = new Set(input.participants.map((p) => p.cid));
      this.assert(unique.size === input.participants.length, 'Повтор участника');
      this.assert(Number.isInteger(input.count) && input.count >= Math.max(1, input.participants.length), 'Укажите участников или количество');
      for (const p of input.participants) {
        const c = this.requireClient(p.cid);
        if (input.type === 'rehab_group') this.assert(this.allowed('rehab_squad') && this.activeInProject(c, 'rehab_squad'), 'В реабилитационную группу добавляются клиенты реабилитационного отряда.');
      }
      if (INST_REQUIRED.includes(input.type)) {
        this.assert(input.inst && INSTITUTIONS.some((i) => i.id === input.inst), 'Для выездов и групп учреждение обязательно.');
      }
      if (input.type === 'rehab_group') {
        this.assert(INSTITUTIONS.find((i) => i.id === input.inst)?.type === 'ufic', 'Реабилитационная группа проводится для клиентов УФИЦ.');
      }
      const e: CrmEvent = { ...clone(input), id: this.uid('e') };
      this.state.events.unshift(e);
      this.addWork('event', e.id, e.participants[0]?.cid, e.date, 'Мероприятие', e.staff);
      for (const p of e.participants) this.history(p.cid, 'Добавлен в мероприятие');
      return e;
    });
  }

  getTests(kind?: string, q?: string) {
    if (this.base === 'psych' || !this.allowed('hiv_testing')) return [];
    const visible = this.state.clients.filter((c) => this.accessible(c));
    const query = (q ?? '').trim().toLowerCase();
    return clone(
      this.state.tests
        .filter((t) => (!kind || t.kind === kind) && visible.some((c) => c.id === t.cid && (!query || c.uik.toLowerCase().includes(query))))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((t) => this.projectTest(t)),
    );
  }

  createTest(input: Omit<HivTest, 'id' | 'by'> & { by?: string }) {
    return this.tx('outreach', () => {
      const c = this.requireClient(input.cid);
      this.assert(this.canWrite('hiv_test', 'result') && this.canWrite('hiv_test', 'comment'), 'Нет права записи полей теста', 403);
      this.assert(this.allowed('hiv_testing') && this.activeInProject(c, 'hiv_testing'), 'Клиент не в проекте тестирования.', 403);
      this.assert(input.kind in TEST_KINDS && input.result && input.result in TEST_RESULTS, 'Выберите результат.');
      this.assert(typeof input.comment === 'string' && input.comment.trim().length > 0, 'Добавьте комментарий.');
      this.validateDate(input.date);
      const t: HivTest = { ...clone(input), by: input.by || this.user.name, comment: input.comment.trim(), id: this.uid('t') };
      this.state.tests.unshift(t);
      this.addWork('test', t.id, t.cid, t.date, 'Тестирование', t.by);
      this.history(c.id, 'Внесён тест');
      return this.projectTest(t);
    });
  }

  revealTest(id: string): { result: string } {
    return this.tx('clinicalRead', () => {
      const t = this.state.tests.find((t) => t.id === id);
      this.assert(t && this.allowed('hiv_testing') && this.canRead('hiv_test', 'result'), 'Тест недоступен', 403);
      this.requireClient(t.cid);
      this.history(t.cid, 'Открыт результат теста');
      return { result: t.result! };
    });
  }

  getFollowups() {
    if (this.base === 'psych' || !this.allowed('support')) return [];
    const visible = this.state.clients.filter((c) => this.accessible(c));
    return clone(
      this.state.followups
        .filter((f) => visible.some((c) => c.id === f.cid))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((f) => this.projectFollowup(f)),
    );
  }

  createFollowup(input: Omit<FollowUp, 'id' | 'staff'>, planned: string | null) {
    return this.tx('outreach', () => {
      const c = this.requireClient(input.cid);
      this.validateDate(input.date);
      const latestCase = this.state.cases.find((r) => r.cid === c.id);
      this.assert(!latestCase || latestCase.status === 'active', 'Сопровождение не активно: сначала зафиксируйте согласие');
      this.assert(this.canWrite('follow_up', 'consent') && this.canWrite('follow_up', 'result'), 'Нет права записи полей сопровождения', 403);
      this.assert(this.allowed('support') && this.activeInProject(c, 'support'), 'Нет доступа к сопровождению', 403);
      this.assert(input.consent === true, 'Отметьте согласие или не сохраняйте контакт.');
      this.assert(FU_TYPES.includes(input.type) && input.result && FU_RESULTS.includes(input.result), 'Проверьте согласие и поля контакта');
      if (planned) this.assert(planned >= input.date, 'Следующий контакт не раньше текущего.');
      const f: FollowUp = { ...clone(input), id: this.uid('f'), staff: this.user.name };
      this.state.followups.unshift(f);
      this.addWork('followup', f.id, f.cid, f.date, 'Контакт сопровождения', this.user.name);
      c.planned = planned;
      c.version++;
      this.history(c.id, 'Отмечен контакт сопровождения');
      return this.projectFollowup(f);
    });
  }

  getCases(): SupportCase[] {
    if (!this.clinical()) return [];
    return clone(this.state.cases.filter((r) => this.state.clients.some((c) => c.id === r.cid && this.accessible(c))));
  }

  supportDecision(input: { cid: string; testId?: string; decision: SupportCase['decision']; date: string; note?: string }) {
    return this.tx('outreach', () => {
      const c = this.requireClient(input.cid);
      this.requireProject('support');
      this.validateDate(input.date);
      this.assert(['accepted', 'refused', 'independent'].includes(input.decision), 'Выберите решение');
      if (input.testId) {
        this.assert(this.state.tests.some((t) => t.id === input.testId && t.cid === c.id && t.result === 'positive'), 'Положительный тест не найден');
      }
      this.assert(!this.state.cases.some((r) => r.cid === c.id && r.status === 'active'), 'Клиент уже на сопровождении', 409);
      const r: SupportCase = {
        id: this.uid('case'),
        cid: c.id,
        project: 'support',
        by: this.user.name,
        date: input.date,
        decision: input.decision,
        status: input.decision === 'accepted' ? 'active' : input.decision,
        stages: input.decision === 'accepted' ? [{ key: 'started', date: input.date }] : [],
        note: String(input.note ?? ''),
      };
      this.state.cases.unshift(r);
      if (input.decision === 'accepted') {
        const p = c.projects.find((p) => p.code === 'support');
        if (p) p.excluded = null;
        else c.projects.push({ code: 'support', enrolled: input.date, excluded: null });
        c.planned = addDaysIso(input.date, 14);
        c.version++;
      }
      this.history(c.id, input.decision === 'accepted' ? 'Получено согласие, начато сопровождение' : input.decision === 'refused' ? 'Отказ от сопровождения' : 'Самостоятельное обращение');
      return r;
    });
  }

  addMilestone(id: string, key: string, when: string) {
    return this.tx('outreach', () => {
      const r = this.state.cases.find((r) => r.id === id);
      this.assert(r, 'Запись недоступна', 404);
      this.requireClient(r.cid);
      this.assert(r.status === 'active', 'Сопровождение не активно');
      this.validateDate(when);
      const next = STAGES[r.stages.length];
      this.assert(next?.[0] === key, 'Соблюдайте порядок этапов');
      this.assert(when >= r.stages[r.stages.length - 1]!.date, 'Дата раньше предыдущего этапа');
      r.stages.push({ key, date: when });
      this.history(r.cid, 'Этап сопровождения: ' + next[1]);
      return r;
    });
  }

  reviewCase(id: string, decision: 'closed' | 'risk') {
    return this.tx('review', () => {
      const r = this.state.cases.find((r) => r.id === id);
      this.assert(r, 'Запись недоступна', 404);
      this.requireClient(r.cid);
      this.assert(r.status === 'active' && ['closed', 'risk'].includes(decision), 'Решение недоступно');
      if (decision === 'closed') this.assert(r.stages.length === STAGES.length, 'Не все этапы пройдены');
      r.status = decision === 'closed' ? 'closed' : 'active';
      r.risk = decision === 'risk';
      r.reviewedBy = this.user.name;
      r.reviewedAt = new Date().toISOString();
      if (decision === 'closed') this.requireClient(r.cid).planned = null;
      this.history(r.cid, 'Решение руководителя: ' + (decision === 'closed' ? 'сопровождение завершено' : 'риск, контакт продолжается'));
      return r;
    });
  }

  getCorrections(): CorrectionRequest[] {
    if (!this.clinical()) return [];
    return clone(this.state.corrections.filter((q) => this.state.clients.some((c) => c.id === q.cid && this.accessible(c))));
  }

  requestCorrection(input: { entity: CorrectionRequest['entity']; targetId: string; field: string; value: unknown; reason: string }) {
    return this.tx('outreach', () => {
      this.assert(typeof input.reason === 'string' && input.reason.trim().length > 0, 'Укажите причину');
      const { record, cid } = this.resolveCorrectionTarget(input.entity, input.targetId);
      this.assert(this.isCorrectable(input.entity, input.field), 'Поле недоступно для исправления', 403);
      const proposed = this.normalizeCorrectionValue(input.entity, input.field, input.value);
      const before = this.readCorrectionValue(record, input.entity, input.field);
      this.assert(JSON.stringify(before) !== JSON.stringify(proposed), 'Значение не изменилось');
      this.assert(
        !this.state.corrections.some((q) => q.entity === input.entity && q.targetId === input.targetId && q.field === input.field && q.status === 'pending'),
        'Запрос по этому полю уже ожидает решения',
        409,
      );
      const q: CorrectionRequest = {
        id: this.uid('cor'),
        entity: input.entity,
        targetId: input.targetId,
        cid,
        field: input.field,
        before,
        value: proposed,
        reason: input.reason.trim(),
        status: 'pending',
        by: this.user.name,
        date: DEMO_TODAY,
      };
      this.state.corrections.unshift(q);
      this.history(cid, 'Отправлен запрос исправления руководителю проекта');
      return q;
    });
  }

  decideCorrection(id: string, decision: 'approved' | 'rejected', note: string) {
    return this.tx('review', () => {
      const q = this.state.corrections.find((q) => q.id === id);
      this.assert(q, 'Запрос недоступен', 404);
      this.requireClient(q.cid);
      this.assert(q.status === 'pending', 'Запрос уже рассмотрен', 409);
      this.assert(['approved', 'rejected'].includes(decision), 'Выберите решение');
      this.assert(typeof note === 'string' && note.trim().length > 0, 'Укажите комментарий решения');
      const { record } = this.resolveCorrectionTarget(q.entity, q.targetId);
      if (decision === 'approved') {
        const current = this.readCorrectionValue(record, q.entity, q.field);
        this.assert(JSON.stringify(current) === JSON.stringify(q.before), 'Исходные данные изменились; создайте новый запрос', 409);
        if (q.field === 'uik') {
          this.assert(!this.state.clients.some((c) => c.id !== record.id && c.uik.toLowerCase() === String(q.value).toLowerCase()), 'УИК уже используется', 409);
        }
        const field = FIELD_DEFINITIONS.find((f) => f.key === q.field);
        if (q.entity === 'client' && field?.extra) (record as unknown as Client).extra[q.field] = String(q.value);
        else if (q.field === 'age') (record as unknown as Record<string, unknown>)[q.field] = q.value === '' || q.value === null ? null : Number(q.value);
        else (record as unknown as Record<string, unknown>)[q.field] = q.value;
        if ('version' in record && typeof record.version === 'number') record.version++;
      }
      Object.assign(q, { status: decision, reviewNote: note.trim(), reviewedAt: new Date().toISOString(), reviewedBy: this.user.name });
      this.history(q.cid, 'Решение руководителя по исправлению: ' + (decision === 'approved' ? 'одобрено' : 'отклонено'));
      return q;
    });
  }

  private resolveCorrectionTarget(entity: CorrectionRequest['entity'], id: string): { record: Record<string, unknown> & { id: string }; cid: string } {
    if (entity === 'client') {
      const c = this.requireClient(id);
      return { record: c as unknown as Record<string, unknown> & { id: string }, cid: c.id };
    }
    if (entity === 'test') {
      const t = this.state.tests.find((t) => t.id === id);
      this.assert(t, 'Запись недоступна', 404);
      this.requireClient(t.cid);
      this.requireProject('hiv_testing');
      return { record: t as unknown as Record<string, unknown> & { id: string }, cid: t.cid };
    }
    if (entity === 'followup') {
      const f = this.state.followups.find((f) => f.id === id);
      this.assert(f, 'Запись недоступна', 404);
      this.requireClient(f.cid);
      this.requireProject('support');
      return { record: f as unknown as Record<string, unknown> & { id: string }, cid: f.cid };
    }
    const e = this.state.events.find((e) => e.id === id);
    this.assert(e, 'Запись недоступна', 404);
    this.assert(e.participants.length > 0 && e.participants.every((p) => this.accessible(this.state.clients.find((c) => c.id === p.cid))), 'Мероприятие недоступно', 403);
    return { record: e as unknown as Record<string, unknown> & { id: string }, cid: e.participants[0]!.cid };
  }

  private isCorrectable(entity: CorrectionRequest['entity'], field: string) {
    if (entity === 'client') return field === 'uik' || FIELD_DEFINITIONS.some((f) => f.key === field && this.canRead('client', field));
    if (entity === 'test') return ['date', 'comment', 'result'].includes(field) && (field === 'date' || this.canRead('hiv_test', field));
    if (entity === 'followup') return ['date', 'comment', 'result'].includes(field) && (field !== 'result' || this.canRead('follow_up', field));
    return ['date', 'topic', 'comment'].includes(field);
  }

  private readCorrectionValue(record: Record<string, unknown>, entity: string, field: string): unknown {
    const f = FIELD_DEFINITIONS.find((f) => f.key === field);
    if (entity === 'client' && f?.extra) return (record as unknown as Client).extra?.[field] ?? null;
    return record[field] ?? null;
  }

  private normalizeCorrectionValue(entity: string, field: string, value: unknown): unknown {
    if (field === 'date') {
      const d = String(value);
      this.validateDate(d);
      return d;
    }
    if (field === 'age') {
      if (value === '' || value === null || value === undefined) return null;
      const n = Number(value);
      this.assert(Number.isInteger(n) && n >= 0 && n <= 120, 'Некорректный возраст');
      return n;
    }
    const s = String(value ?? '').trim();
    this.assert(s.length <= 2000, 'Некорректное значение');
    if (field === 'uik') this.assert(s && !/[<>"'&]/.test(s), 'Некорректный УИК');
    if (entity === 'test' && field === 'result') this.assert(s in TEST_RESULTS, 'Некорректный результат');
    if (entity === 'test' && field === 'comment') this.assert(s.length > 0, 'Комментарий обязателен');
    if (entity === 'followup' && field === 'result') this.assert(FU_RESULTS.includes(s), 'Некорректный результат контакта');
    const f = FIELD_DEFINITIONS.find((f) => f.key === field);
    if (f?.options && s) this.assert(f.options.some((o) => o.value === s), 'Некорректное значение поля');
    if (f?.required) this.assert(s.length > 0, 'Поле обязательно');
    return s;
  }

  private canSeeAllShared() {
    return MANAGER_BASES.includes(this.base);
  }

  getTasks(): Task[] {
    return clone(
      this.state.tasks
        .filter((t) => this.allowed(t.project) && (this.canSeeAllShared() || t.by === this.user.name || t.assignee === this.user.name))
        .sort((a, b) => a.due.localeCompare(b.due)),
    );
  }

  createTask(input: { title: string; project: string; cid?: string | null; type: string; due: string }) {
    return this.tx('tasks', () => {
      this.assert(typeof input.title === 'string' && input.title.trim().length > 0, 'Укажите задачу');
      this.requireProject(input.project);
      if (input.cid) {
        const c = this.requireClient(input.cid);
        this.assert(this.activeInProject(c, input.project), 'Клиент не в выбранном проекте');
      }
      this.assert(TASK_TYPES.some(([k]) => k === input.type), 'Выберите тип задачи');
      this.assert(/^\d{4}-\d{2}-\d{2}$/.test(input.due), 'Укажите срок');
      const t: Task = {
        id: this.uid('task'),
        title: input.title.trim(),
        project: input.project,
        cid: input.cid || null,
        type: input.type,
        due: input.due,
        date: DEMO_TODAY,
        status: 'open',
        by: this.user.name,
        assignee: this.user.name,
        createdBy: this.user.name,
        comments: [],
      };
      this.state.tasks.unshift(t);
      if (t.cid) this.history(t.cid, 'Создана задача');
      return t;
    });
  }

  assignTask(input: { title: string; project: string; assignee: string; cid?: string | null; type?: string; due: string }) {
    return this.tx('manageTasks', () => {
      this.requireProject(input.project);
      const u = this.state.users.find((u) => u.active && u.name === input.assignee && u.projects.includes(input.project));
      this.assert(u, 'Исполнитель не назначен в проект');
      if (input.cid) {
        const c = this.requireClient(input.cid);
        this.assert(this.activeInProject(c, input.project), 'Клиент не в проекте');
      }
      this.assert(/^\d{4}-\d{2}-\d{2}$/.test(input.due), 'Укажите срок');
      const t: Task = {
        id: this.uid('task'),
        title: input.title.trim(),
        project: input.project,
        cid: input.cid || null,
        type: input.type || 'other',
        due: input.due,
        date: DEMO_TODAY,
        by: u.name,
        assignee: u.name,
        createdBy: this.user.name,
        status: 'open',
        comments: [],
      };
      this.state.tasks.unshift(t);
      this.audit('Назначена задача', t.id);
      return t;
    });
  }

  updateTask(id: string, input: { title?: string; assignee?: string; due?: string; cancel?: boolean }) {
    return this.tx('manageTasks', () => {
      const t = this.state.tasks.find((t) => t.id === id);
      this.assert(t && this.allowed(t.project), 'Запись не найдена', 404);
      this.assert(t.status === 'open', 'Задача уже закрыта');
      if (input.cancel) t.status = 'cancelled';
      else {
        const u = this.state.users.find((u) => u.active && u.name === input.assignee && u.projects.includes(t.project));
        this.assert(u && input.due, 'Проверьте исполнителя и срок');
        Object.assign(t, { title: input.title?.trim() || t.title, by: u.name, assignee: u.name, due: input.due });
      }
      this.audit('Изменена задача', id);
      return t;
    });
  }

  completeTask(id: string) {
    return this.tx('tasks', () => {
      const t = this.state.tasks.find((t) => t.id === id && this.allowed(t.project));
      this.assert(t, 'Запись недоступна', 404);
      this.assert(t.status === 'open', 'Задача уже завершена', 409);
      t.status = 'done';
      t.doneAt = DEMO_TODAY;
      this.addWork('task', t.id, t.cid ?? undefined, DEMO_TODAY, t.title, t.by, undefined, t.project);
      if (t.cid) this.history(t.cid, 'Завершена задача');
      return t;
    });
  }

  commentTask(id: string, text: string) {
    return this.tx('tasks', () => {
      const t = this.state.tasks.find((t) => t.id === id && this.allowed(t.project));
      this.assert(t, 'Запись недоступна', 404);
      this.assert(typeof text === 'string' && text.trim().length > 0, 'Введите комментарий');
      t.comments.push({ text: text.trim(), at: new Date().toISOString(), by: this.user.name });
      return t;
    });
  }

  kitStock(id: string): number {
    const k = this.state.kitCatalog.find((k) => k.id === id);
    if (!k) return 0;
    const received = this.state.receipts.filter((r) => r.kit === id && !r.cancelled).reduce((n, r) => n + r.quantity, 0);
    const issued = this.state.kits.filter((r) => r.kit === id).reduce((n, r) => n + r.quantity, 0);
    return k.stock + received - issued;
  }

  goodStock(id: string): number {
    const g = this.state.goods.find((g) => g.id === id);
    if (!g) return 0;
    return g.initial + this.state.goodsMoves.filter((m) => m.good === id).reduce((n, m) => n + m.quantity, 0);
  }

  getKits() {
    return clone({
      catalog: this.state.kitCatalog.map((k) => ({ ...k, available: this.kitStock(k.id) })),
      issues: this.state.kits.filter((k) => this.allowed(k.project) && (this.canSeeAllShared() || k.by === this.user.name)),
    });
  }

  issueKit(input: Omit<KitIssue, 'id' | 'by'>) {
    return this.tx('outreach', () => {
      const c = this.requireClient(input.cid);
      this.requireProject(input.project);
      this.assert(this.activeInProject(c, input.project), 'Клиент не в выбранном проекте');
      const def = this.state.kitCatalog.find((k) => k.id === input.kit);
      this.assert(def, 'Выберите набор');
      this.validateDate(input.date);
      this.assert(Number.isInteger(input.quantity) && input.quantity > 0, 'Количество должно быть целым и положительным');
      this.assert(input.quantity <= this.kitStock(input.kit), 'Недостаточно наборов', 409);
      const r: KitIssue = { ...clone(input), id: this.uid('kit'), by: this.user.name };
      this.state.kits.unshift(r);
      this.history(c.id, 'Выдан набор: ' + def.name + ' × ' + r.quantity);
      this.addWork('kit', r.id, c.id, r.date, 'Выдача набора', this.user.name, 0, r.project);
      return r;
    });
  }

  getSkills(): SkillRecord[] {
    return clone(this.state.skills.filter((s) => s.by === this.user.name || this.canSeeAllShared()));
  }

  setSkill(skill: string, status: SkillRecord['status'], note: string) {
    return this.tx('skills', () => {
      this.assert(['testing', 'counseling', 'support'].includes(skill) && ['planned', 'learning', 'ready'].includes(status), 'Некорректный навык');
      let r = this.state.skills.find((s) => s.skill === skill && s.by === this.user.name);
      if (!r) {
        r = { id: this.uid('skill'), skill, by: this.user.name, status, note: '', date: DEMO_TODAY };
        this.state.skills.push(r);
      }
      Object.assign(r, { status, note: String(note ?? '').slice(0, 2000), date: DEMO_TODAY });
      return r;
    });
  }

  private addWork(kind: WorkKind, source: string, cid: string | undefined, when: string, title: string, by: string, amount?: number, projectOverride?: string) {
    if (this.state.work.some((w) => w.source === source)) return;
    const client = cid ? this.state.clients.find((c) => c.id === cid) : undefined;
    const project =
      projectOverride ??
      (kind === 'test' ? 'hiv_testing' : kind === 'followup' ? 'support' : client?.projects.find((p) => !p.excluded)?.code ?? 'hiv_testing');
    const rate = this.state.ratePlans.find((r) => r.project === project && r.kind === kind)?.rate ?? DEFAULT_RATES[kind as keyof typeof DEFAULT_RATES] ?? 0;
    this.state.work.unshift({
      id: this.uid('w'),
      source,
      kind,
      cid,
      project,
      date: when,
      title,
      by,
      amount: amount ?? rate,
      rate,
      quantity: 1,
    });
  }

  getWorklog(month?: string, all = false): Omit<import('@/types/domain').WorkRecord, 'cid'>[] {
    this.access('reports');
    const known = new Set(this.state.work.map((w) => w.source));
    const infer = (cid?: string, kind?: WorkKind) =>
      kind === 'test' ? 'hiv_testing' : kind === 'followup' ? 'support' : this.state.clients.find((c) => c.id === cid)?.projects.find((p) => !p.excluded)?.code ?? 'hiv_testing';
    const legacy = [
      ...this.state.tests.map((t) => ({ source: t.id, kind: 'test' as WorkKind, cid: t.cid, date: t.date, by: t.by, title: 'Тестирование' })),
      ...this.state.events.map((e) => ({ source: e.id, kind: 'event' as WorkKind, cid: e.participants[0]?.cid, date: e.date, by: e.staff, title: 'Мероприятие' })),
      ...this.state.followups.map((f) => ({ source: f.id, kind: 'followup' as WorkKind, cid: f.cid, date: f.date, by: f.staff, title: 'Контакт' })),
    ]
      .filter((w) => !known.has(w.source))
      .map((w) => {
        const project = infer(w.cid, w.kind);
        const rate = this.state.ratePlans.find((r) => r.project === project && r.kind === w.kind)?.rate ?? 0;
        return { ...w, id: 'derived:' + w.source, project, rate, quantity: 1, amount: rate };
      });
    const scope = this.scope();
    const ownOnly = !all && !this.canSeeAllShared();
    return clone(
      [...this.state.work.map((w) => ({ ...w, project: w.project || infer(w.cid, w.kind) })), ...legacy]
        .filter((w) => scope.includes(w.project) && (!month || w.date.startsWith(month)) && (!ownOnly || w.by === this.user.name))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map(({ cid: _cid, ...w }) => w),
    );
  }

  listRoleRecords(kind: string) {
    const perms: Record<string, RoleBase[]> = {
      trips: ['coord', 'pm', 'director', 'admin', 'outreach'],
      appointments: ['coord', 'pm', 'psych', 'outreach', 'admin'],
      consultations: ['psych'],
      receipts: ['warehouse', 'admin'],
      goodsMoves: ['warehouse', 'admin'],
      assemblies: ['warehouse', 'admin'],
      contacts: ['coord', 'pm', 'admin'],
      assets: ['admin'],
      tokens: ['admin'],
      audit: ['admin'],
      errors: ['admin'],
      leads: ['fund'],
      donations: ['fund'],
      campaigns: ['fund'],
    };
    this.assert(perms[kind]?.includes(this.base), 'Раздел недоступен', 403);
    const scope = this.scope();
    const rows = (this.state as unknown as Record<string, Record<string, unknown>[]>)[kind]!;
    return clone(
      rows.filter(
        (r) =>
          (!r.project || scope.includes(String(r.project))) &&
          (kind !== 'consultations' || r.by === this.user.name) &&
          (kind !== 'appointments' || !['psych', 'outreach'].includes(this.base) || r.assignee === this.user.name) &&
          (kind !== 'trips' || this.base !== 'outreach' || (r.staff as string[]).includes(this.user.name)),
      ),
    );
  }

  saveTrip(input: Omit<Trip, 'id' | 'status' | 'by' | 'hours' | 'tests'>, id?: string) {
    return this.tx('trips', () => {
      this.requireProject(input.project);
      this.assert(/^\d{4}-\d{2}-\d{2}$/.test(input.date), 'Укажите дату');
      const selected = this.state.users.filter((u) => u.active && input.staff.includes(u.name) && u.projects.includes(input.project) && this.state.roles.find((r) => r.id === u.role)?.base === 'outreach');
      this.assert(selected.length > 0 && selected.length === new Set(input.staff).size, 'Выберите аутрич-сотрудников проекта');
      if (id) {
        const old = this.state.trips.find((t) => t.id === id);
        this.assert(old?.status === 'planned', 'Выезд уже рассмотрен');
      }
      const r: Trip = { ...clone(input), id: id || this.uid('trip'), status: 'planned', by: this.user.name, hours: 0, tests: 0 };
      if (id) Object.assign(this.state.trips.find((t) => t.id === id)!, r);
      else this.state.trips.unshift(r);
      this.audit('Запланирован выезд', r.id);
      return r;
    });
  }

  reportTrip(id: string, input: { tests: number; hours: number; note?: string }) {
    return this.tx('outreach', () => {
      const r = this.state.trips.find((t) => t.id === id);
      this.assert(r && r.staff.includes(this.user.name) && r.status === 'planned' && r.date <= DEMO_TODAY, 'Выезд недоступен');
      this.assert(Number.isInteger(input.tests) && input.tests >= 0 && Number.isFinite(input.hours) && input.hours > 0, 'Проверьте число тестов и часы');
      Object.assign(r, { status: 'reported', tests: input.tests, hours: input.hours, reportNote: input.note || '' });
      this.audit('Сдан отчёт по выезду', id);
      return r;
    });
  }

  reviewTrip(id: string, approved: boolean, note: string) {
    return this.tx('trips', () => {
      const r = this.state.trips.find((t) => t.id === id);
      this.assert(r && this.allowed(r.project) && r.status === 'reported', 'Нет отчёта по выезду');
      this.assert(typeof note === 'string' && note.trim().length > 0, 'Укажите комментарий');
      r.reviewNote = note.trim();
      r.status = approved ? 'approved' : 'planned';
      if (approved) {
        for (const by of r.staff) {
          const source = r.id + ':' + by;
          if (!this.state.work.some((w) => w.source === source)) {
            const rate = this.state.ratePlans.find((p) => p.project === r.project && p.kind === 'trip')?.rate ?? 500;
            this.state.work.unshift({
              id: this.uid('work'),
              source,
              kind: 'trip',
              project: r.project,
              date: r.date,
              by,
              title: 'Выезд: ' + r.location,
              quantity: r.hours,
              rate,
              amount: rate * r.hours,
            });
          }
        }
      }
      this.audit('Рассмотрен выезд', id);
      return r;
    });
  }

  createAppointment(input: { project: string; cid?: string | null; title: string; type: string; assignee: string; date: string; time: string }) {
    return this.tx('schedule', () => {
      this.requireProject(input.project);
      if (input.cid) this.requireClient(input.cid);
      const u = this.state.users.find((u) => u.active && u.name === input.assignee && u.projects.includes(input.project));
      this.assert(u && input.title?.trim(), 'Проверьте исполнителя и название');
      this.assert(/^\d{4}-\d{2}-\d{2}$/.test(input.date) && /^\d{2}:\d{2}$/.test(input.time), 'Укажите дату и время');
      this.assert(!this.state.appointments.some((a) => a.assignee === u.name && a.date === input.date && a.time === input.time && a.status === 'planned'), 'В это время сотрудник занят', 409);
      const r = { id: this.uid('appointment'), project: input.project, cid: input.cid || null, title: input.title.trim(), type: input.type, assignee: u.name, date: input.date, time: input.time, status: 'planned' as const, by: this.user.name };
      this.state.appointments.unshift(r);
      this.audit('Запланировано событие', r.id);
      return r;
    });
  }

  saveConsultation(input: Omit<Consultation, 'id' | 'by'>, id?: string) {
    return this.tx('consultations', () => {
      this.requireProject(input.project);
      const c = this.requireClient(input.cid);
      this.assert(this.activeInProject(c, input.project) && input.request?.trim(), 'Проверьте клиента и запрос');
      this.validateDate(input.date);
      this.assert(input.score === null || (Number.isInteger(input.score) && input.score >= 0 && input.score <= 10), 'Оценка от 0 до 10');
      const old = id ? this.state.consultations.find((r) => r.id === id) : null;
      this.assert(!old || old.by === this.user.name, 'Консультация другого специалиста', 403);
      const r: Consultation = { ...clone(input), id: id || this.uid('consultation'), by: this.user.name };
      if (old) Object.assign(old, r);
      else this.state.consultations.unshift(r);
      if (r.appointment) {
        const a = this.state.appointments.find((a) => a.id === r.appointment);
        this.assert(a && a.assignee === this.user.name && (!a.cid || a.cid === r.cid), 'Запись к другому специалисту');
        a.status = 'done';
      }
      this.history(c.id, 'Проведена консультация психолога');
      this.audit(id ? 'Изменена консультация' : 'Создана консультация', r.id);
      return r;
    });
  }

  getInventory() {
    this.access('inventory');
    return clone({
      kits: this.state.kitCatalog.map((k) => ({ ...k, available: this.kitStock(k.id) })),
      goods: this.state.goods.map((g) => ({ ...g, available: this.goodStock(g.id) })),
      recipes: this.state.recipes,
      issues: this.state.kits.map((k) => ({ ...k, recipient: this.state.clients.find((c) => c.id === k.cid)?.uik || '—' })),
    });
  }

  addSupply(input: { kind: 'kit' | 'good'; item: string; quantity: number; supplier: string; date: string; note?: string }) {
    return this.tx('inventory', () => {
      this.assert(Number.isInteger(input.quantity) && input.quantity > 0 && input.supplier?.trim(), 'Проверьте количество и поставщика');
      this.validateDate(input.date);
      const r = { id: this.uid('supply'), date: input.date, quantity: input.quantity, supplier: input.supplier.trim(), note: input.note || '', by: this.user.name };
      if (input.kind === 'kit') {
        this.assert(this.state.kitCatalog.some((k) => k.id === input.item), 'Набор не найден');
        this.state.receipts.unshift({ ...r, kit: input.item });
      } else {
        this.assert(this.state.goods.some((g) => g.id === input.item), 'Товар не найден');
        this.state.goodsMoves.unshift({ ...r, good: input.item });
      }
      this.audit('Принята поставка', r.id);
      return r;
    });
  }

  cancelSupply(kind: 'kit' | 'good', id: string) {
    return this.tx('inventory', () => {
      const table = kind === 'kit' ? this.state.receipts : this.state.goodsMoves;
      const r = table.find((r) => r.id === id);
      this.assert(r && !r.cancelled && !r.assembly && r.quantity > 0, 'Эту запись нельзя отменить');
      const available = kind === 'kit' ? this.kitStock(r.kit!) : this.goodStock(r.good!);
      this.assert(available >= r.quantity, 'Поставка уже использована', 409);
      r.cancelled = true;
      if (kind !== 'kit') r.quantity = 0;
      this.audit('Отменена поставка', id);
      return r;
    });
  }

  assembleKit(kit: string, quantity: number) {
    return this.tx('inventory', () => {
      this.assert(Number.isInteger(quantity) && quantity > 0, 'Проверьте количество');
      const recipe = this.state.recipes.find((r) => r.kit === kit);
      this.assert(recipe && recipe.parts.length > 0, 'Рецепт не задан');
      for (const p of recipe.parts) this.assert(this.goodStock(p.good) >= p.qty * quantity, 'Недостаточно комплектующих', 409);
      const id = this.uid('assembly');
      for (const p of recipe.parts) {
        this.state.goodsMoves.unshift({ id: this.uid('move'), good: p.good, quantity: -p.qty * quantity, date: DEMO_TODAY, by: this.user.name, assembly: id, supplier: 'Сборка набора' });
      }
      this.state.receipts.unshift({ id: this.uid('receipt'), kit, quantity, date: DEMO_TODAY, by: this.user.name, assembly: id, supplier: 'Комплектация' });
      const r = { id, kit, quantity, date: DEMO_TODAY, by: this.user.name };
      this.state.assemblies.unshift(r);
      this.audit('Собраны наборы', id);
      return r;
    });
  }

  saveKit(input: { name: string; parts: { good: string; qty: number }[] }, id?: string) {
    return this.tx(this.base === 'admin' ? 'admin' : 'inventory', () => {
      const old = id ? this.state.kitCatalog.find((k) => k.id === id) : null;
      this.assert(!id || old, 'Набор не найден');
      this.assert(Array.isArray(input.parts) && input.parts.length > 0 && input.name?.trim(), 'Добавьте комплектующие');
      this.assert(new Set(input.parts.map((p) => p.good)).size === input.parts.length, 'Комплектующее повторяется');
      for (const p of input.parts) this.assert(this.state.goods.some((g) => g.id === p.good) && Number.isInteger(p.qty) && p.qty > 0, 'Проверьте рецепт');
      const kit = { id: id || this.uid('kit-type'), name: input.name.trim(), stock: old?.stock || 0 };
      if (old) Object.assign(old, kit);
      else this.state.kitCatalog.push(kit);
      const recipe = this.state.recipes.find((r) => r.kit === kit.id);
      if (recipe) recipe.parts = clone(input.parts);
      else this.state.recipes.push({ kit: kit.id, parts: clone(input.parts) });
      this.audit('Настроен состав набора', kit.id);
      return kit;
    });
  }

  saveGood(name: string, unit: string) {
    return this.tx('inventory', () => {
      this.assert(name?.trim() && unit?.trim(), 'Заполните название и единицу');
      const g = { id: this.uid('good'), name: name.trim(), unit: unit.trim(), initial: 0 };
      this.state.goods.push(g);
      this.audit('Добавлен товар', g.id);
      return g;
    });
  }

  getRates() {
    this.access('rates');
    const scope = this.scope();
    return clone(this.state.ratePlans.filter((r) => scope.includes(r.project)));
  }

  setRate(input: { project: string; kind: WorkKind; rate: number; unit?: string }) {
    return this.tx('rates', () => {
      this.requireProject(input.project);
      this.assert(Number.isFinite(input.rate) && input.rate >= 0 && input.kind?.trim(), 'Ставка неотрицательна');
      let r = this.state.ratePlans.find((r) => r.project === input.project && r.kind === input.kind);
      if (!r) {
        r = { id: this.uid('rate'), project: input.project, kind: input.kind, rate: input.rate, unit: 'за запись' };
        this.state.ratePlans.push(r);
      }
      Object.assign(r, { rate: input.rate, unit: input.unit || 'за запись' });
      this.audit('Изменена ставка', r.id);
      return r;
    });
  }

  addLabor(input: { project: string; assignee: string; title: string; kind: WorkKind; quantity: number; date: string }) {
    return this.tx('labor', () => {
      this.requireProject(input.project);
      this.assert(this.state.users.some((u) => u.active && u.name === input.assignee && u.projects.includes(input.project)), 'Исполнитель не в проекте');
      this.assert(Number.isFinite(input.quantity) && input.quantity > 0 && input.title?.trim(), 'Проверьте количество и работу');
      this.validateDate(input.date);
      const rate = this.state.ratePlans.find((r) => r.project === input.project && r.kind === input.kind)?.rate;
      this.assert(rate !== undefined, 'Для этого типа не задана ставка');
      const r = { id: this.uid('work'), source: this.uid('manual'), kind: input.kind, project: input.project, date: input.date, by: input.assignee, title: input.title.trim(), quantity: input.quantity, rate, amount: input.quantity * rate, createdBy: this.user.name };
      this.state.work.unshift(r);
      this.audit('Учтена работа', r.id);
      return r;
    });
  }

  saveContact(input: { project: string; name: string; institution: string; phone?: string; note?: string }) {
    return this.tx('contacts', () => {
      this.requireProject(input.project);
      this.assert(input.name?.trim() && input.institution?.trim(), 'Заполните контакт и учреждение');
      const r = { id: this.uid('contact'), project: input.project, name: input.name.trim(), institution: input.institution.trim(), phone: input.phone || '', note: input.note || '', by: this.user.name };
      this.state.contacts.unshift(r);
      this.audit('Добавлен контакт учреждения', r.id);
      return r;
    });
  }

  saveProject(input: { name: string; short: string; budget: number; status: Project['status'] }, id?: string) {
    return this.tx('projects', () => {
      this.assert(input.name?.trim() && input.short?.trim() && Number.isFinite(input.budget) && input.budget >= 0, 'Проверьте название и бюджет');
      const r = { id: id || this.uid('project'), name: input.name.trim(), short: input.short.trim(), color: 'oklch(0.6 0.13 152)', budget: input.budget, status: input.status || 'active' };
      if (id) {
        const old = this.state.projectCatalog.find((p) => p.id === id);
        this.assert(old && this.allowed(id), 'Проект недоступен');
        Object.assign(old, r);
      } else {
        this.state.projectCatalog.push(r);
        this.user.projects.push(r.id);
      }
      this.audit(id ? 'Изменён проект' : 'Создан проект', r.id);
      return r;
    });
  }

  getTeam() {
    this.assert(MANAGER_BASES.includes(this.base), 'Команда недоступна', 403);
    const scope = this.scope();
    return clone(this.state.users.filter((u) => u.projects.some((p) => scope.includes(p)) || u.id === this.user.id));
  }

  saveUser(input: Omit<UserProfile, 'id' | 'firstLogin'> & { id?: string }) {
    return this.tx('team', () => {
      const old = input.id ? this.state.users.find((u) => u.id === input.id) : null;
      if (old) this.assert(this.base === 'admin' || old.projects.some((p) => this.allowed(p)), 'Сотрудник недоступен');
      this.assert(this.base === 'admin' || (input.role === 'outreach' && (!old || old.role === 'outreach')), 'Координатор создаёт и изменяет только аутрич-сотрудников', 403);
      this.assert(this.state.roles.some((r) => r.id === input.role && r.active), 'Роль недоступна');
      this.assert(Array.isArray(input.projects) && input.projects.length > 0 && input.projects.every((p) => this.allowed(p)), 'Выберите назначенные проекты');
      this.assert(input.login?.trim() && input.name?.trim(), 'Укажите логин и имя');
      this.assert(!this.state.users.some((u) => u.id !== input.id && (u.login === input.login || u.name === input.name)), 'Логин или имя уже используется', 409);
      this.assert(!old || old.id !== this.user.id || (input.active && input.role === old.role), 'Нельзя отключить собственную текущую роль');
      const r: UserProfile = {
        id: input.id || this.uid('user'),
        name: input.name.trim(),
        login: input.login.trim(),
        phone: input.phone || '',
        role: input.role,
        projects: [...new Set(input.projects)],
        active: input.active !== false,
        firstLogin: old?.firstLogin ?? true,
        duties: input.duties || '',
        skills: input.skills || '',
      };
      if (old) Object.assign(old, r);
      else this.state.users.push(r);
      this.audit(input.id ? 'Изменён сотрудник' : 'Создан сотрудник', r.id);
      return r;
    });
  }

  getRoles() {
    this.access('admin');
    return clone(this.state.roles);
  }

  saveRole(input: { name: string; base: RoleBase; active: boolean }, id?: string) {
    return this.tx('admin', () => {
      const old = id ? this.state.roles.find((r) => r.id === id) : null;
      this.assert(!old || old.id !== 'admin' || input.active !== false, 'Системную роль администратора нельзя отключить');
      this.assert(!old || old.id !== this.user.role || input.active !== false, 'Нельзя отключить свою роль');
      const template = ROLE_DEFINITIONS.find((d) => d.id === input.base);
      this.assert(template && input.name?.trim(), 'Выберите базовый профиль');
      const r = {
        id: id || this.uid('role'),
        name: input.name.trim(),
        base: old?.base || template.base,
        pages: old?.pages || [...template.pages],
        ops: old?.ops || [...template.ops],
        active: input.active !== false,
      };
      if (old) Object.assign(old, r);
      else {
        this.state.roles.push(r);
        this.state.grants[r.id] = clone(this.state.grants[template.id] || {});
      }
      this.audit('Настроена роль', r.id);
      return r;
    });
  }

  getRoleGrants(roleId: string): FieldGrants {
    this.access('admin');
    return clone(this.state.grants[roleId] || {});
  }

  setFieldGrant(roleId: string, form: GrantForm, key: string, level: GrantLevel) {
    return this.tx('admin', () => {
      this.assert(this.state.roles.some((r) => r.id === roleId), 'Роль не найдена');
      this.assert(['none', 'read', 'write'].includes(level), 'Некорректный уровень');
      const keys =
        form === 'client'
          ? FIELD_DEFINITIONS.map((f) => f.key)
          : form === 'hiv_test'
            ? ['result', 'comment']
            : form === 'follow_up'
              ? ['result', 'consent']
              : [];
      this.assert(keys.includes(key), 'Поле не найдено');
      this.state.grants[roleId] ||= {};
      this.state.grants[roleId][form] ||= {};
      if (level === 'none') delete this.state.grants[roleId][form]![key];
      else this.state.grants[roleId][form]![key] = level;
      this.audit('Изменён доступ к полю', `${roleId}:${key}`);
      return true;
    });
  }

  setRoleCapability(roleId: string, permission: string, enabled: boolean) {
    return this.tx('admin', () => {
      const r = this.state.roles.find((r) => r.id === roleId);
      this.assert(r, 'Роль не найдена');
      this.assert(permission !== 'review' || r.base === 'pm', 'Решения по исправлениям закреплены за руководителем проекта');
      this.assert(r.id !== 'admin' || permission !== 'admin' || enabled, 'Нельзя убрать управление у администратора');
      if (enabled && !r.ops.includes(permission)) r.ops.push(permission);
      if (!enabled) r.ops = r.ops.filter((p) => p !== permission);
      this.audit('Изменены полномочия роли', `${roleId}:${permission}`);
      return r;
    });
  }

  saveAsset(input: { name: string; inventory: string; user: string; note?: string }) {
    return this.tx('admin', () => {
      this.assert(this.state.users.some((u) => u.id === input.user), 'Сотрудник не найден');
      this.assert(input.name?.trim() && input.inventory?.trim(), 'Заполните название и номер');
      this.assert(!this.state.assets.some((a) => a.inventory === input.inventory), 'Номер уже используется', 409);
      const r = { id: this.uid('asset'), name: input.name.trim(), inventory: input.inventory.trim(), user: input.user, note: input.note || '', date: DEMO_TODAY, by: this.user.name };
      this.state.assets.unshift(r);
      this.audit('Выдано имущество', r.id);
      return r;
    });
  }

  createToken(name: string) {
    return this.tx('admin', () => {
      this.assert(name?.trim(), 'Укажите название');
      const r = { id: this.uid('token'), name: name.trim(), preview: 'demo_' + this.uid('local').slice(-12), status: 'active' as const, date: DEMO_TODAY, by: this.user.name };
      this.state.tokens.unshift(r);
      this.audit('Создан демонстрационный токен', r.id);
      return r;
    });
  }

  revokeToken(id: string) {
    return this.tx('admin', () => {
      const t = this.state.tokens.find((t) => t.id === id);
      this.assert(t && t.status === 'active', 'Токен уже отозван');
      t.status = 'revoked';
      this.audit('Отозван демо-токен', id);
      return t;
    });
  }

  recordError(message: string) {
    try {
      return this.tx('error', () => {
        const r = { id: this.uid('error'), at: new Date().toISOString(), message: String(message).slice(0, 2000), by: this.user.name };
        this.state.errors.unshift(r);
        return true;
      });
    } catch {
      return false;
    }
  }

  saveLead(input: Omit<Lead, 'id' | 'date' | 'by'>, id?: string) {
    return this.tx('fund', () => {
      this.assert(['individual', 'company', 'grant'].includes(input.type) && ['new', 'contact', 'proposal', 'won', 'lost'].includes(input.stage), 'Проверьте тип и статус');
      this.assert(input.name?.trim(), 'Укажите имя лида');
      this.assert(!input.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email), 'Проверьте email');
      const r: Lead = { ...clone(input), id: id || this.uid('lead'), date: DEMO_TODAY, by: this.user.name };
      if (id) {
        const old = this.state.leads.find((l) => l.id === id);
        this.assert(old, 'Лид не найден');
        Object.assign(old, r);
      } else this.state.leads.unshift(r);
      this.audit('Сохранён лид', r.id);
      return r;
    });
  }

  addDonation(input: Omit<Donation, 'id' | 'by'>) {
    return this.tx('fund', () => {
      this.requireProject(input.project);
      this.assert(this.state.leads.some((l) => l.id === input.lead), 'Выберите лида');
      this.assert(Number.isFinite(input.amount) && input.amount > 0, 'Проверьте сумму');
      this.validateDate(input.date);
      const r: Donation = { ...clone(input), id: this.uid('donation'), by: this.user.name };
      this.state.donations.unshift(r);
      this.audit('Учтено пожертвование', r.id);
      return r;
    });
  }

  saveCampaign(input: { title: string; body: string; segment: Campaign['segment'] }) {
    return this.tx('fund', () => {
      this.assert(['all', 'individual', 'company', 'grant'].includes(input.segment) && input.title?.trim() && input.body?.trim(), 'Заполните тему и текст');
      const r: Campaign = { id: this.uid('campaign'), title: input.title.trim(), body: input.body.trim(), segment: input.segment, status: 'draft', date: DEMO_TODAY, by: this.user.name };
      this.state.campaigns.unshift(r);
      this.audit('Создан черновик рассылки', r.id);
      return r;
    });
  }

  campaignRecipients(id: string) {
    this.access('fund');
    const r = this.state.campaigns.find((c) => c.id === id);
    this.assert(r, 'Рассылка не найдена');
    return clone(this.state.leads.filter((l) => l.consent && l.email && l.stage !== 'lost' && (r.segment === 'all' || l.type === r.segment)).map((l) => ({ name: l.name, email: l.email })));
  }

  simulateCampaign(id: string) {
    return this.tx('fund', () => {
      const r = this.state.campaigns.find((c) => c.id === id);
      this.assert(r && r.status === 'draft', 'Рассылка уже отмечена');
      const recipients = this.state.leads.filter((l) => l.consent && l.email && l.stage !== 'lost' && (r.segment === 'all' || l.type === r.segment));
      this.assert(recipients.length > 0, 'Нет получателей с согласием');
      r.status = 'simulated';
      r.recipientCount = recipients.length;
      r.simulatedAt = new Date().toISOString();
      this.audit('Имитация рассылки без отправки', id);
      return r;
    });
  }

  projectSummary(): ProjectSummary[] {
    this.assert(['coord', 'pm', 'director', 'admin', 'fund'].includes(this.base), 'Аналитика недоступна', 403);
    const scope = this.scope();
    return clone(
      this.state.projectCatalog
        .filter((p) => scope.includes(p.id))
        .map((p) => {
          const cs = this.state.clients.filter((c) => this.activeInProject(c, p.id));
          const ids = new Set(cs.map((c) => c.id));
          return {
            project: p.id,
            name: p.name,
            status: p.status,
            budget: p.budget,
            clients: cs.length,
            tests: p.id === 'hiv_testing' ? this.state.tests.filter((t) => ids.has(t.cid)).length : 0,
            cases: p.id === 'support' ? cs.filter((c) => this.state.cases.find((r) => r.cid === c.id)?.status !== 'closed').length : 0,
            consultations: this.state.consultations.filter((r) => r.project === p.id).length,
            tasks: this.state.tasks.filter((t) => t.project === p.id && t.status === 'open').length,
            donations: this.state.donations.filter((d) => d.project === p.id).reduce((n, d) => n + d.amount, 0),
          };
        }),
    );
  }

  fundSummary() {
    this.access('fundReports');
    return clone({
      leads: this.state.leads.length,
      won: this.state.leads.filter((l) => l.stage === 'won').length,
      total: this.state.donations.reduce((n, d) => n + d.amount, 0),
      projects: this.projectSummary(),
    });
  }

  exportReport(formatType: 'json' | 'csv' | 'xml') {
    if (this.base === 'fund') {
      const data = this.fundSummary();
      return serializeReport(data, formatType);
    }
    this.access('reports');
    if (this.base === 'warehouse') {
      return serializeReport(this.getInventory(), formatType);
    }
    return serializeReport(
      { projects: this.projectSummary(), work: this.getWorklog(undefined, true), trips: this.state.trips.filter((t) => this.allowed(t.project)) },
      formatType,
    );
  }
}
