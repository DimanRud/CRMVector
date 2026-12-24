import type {
  Appointment,
  Campaign,
  Client,
  ClientFilters,
  Consultation,
  CrmEvent,
  DashboardSummary,
  Donation,
  FieldDefinition,
  FieldGrants,
  FollowUp,
  GrantForm,
  GrantLevel,
  HivTest,
  Institution,
  KitIssue,
  Lead,
  Paginated,
  Project,
  ProjectSummary,
  RoleDefinition,
  RoleBase,
  SessionInfo,
  SkillRecord,
  SupportCase,
  Task,
  Trip,
  UserProfile,
  WorkKind,
  WorkRecord,
} from '@/types/domain';

const AUTH_TOKEN_KEY = 'crm-nko-auth-token';

// Режим заглушек (MSW): явный флаг VITE_ENABLE_MSW=true или тестовый прогон.
// Иначе фронт ходит на живой бэкенд (vite-прокси /api) с JWT демо-входа.
export const isMock = import.meta.env.VITE_ENABLE_MSW === 'true' || import.meta.env.MODE === 'test';

// vitest (jsdom) не публикует bare-global localStorage — только window.localStorage
function tokenStorage(): Storage | null {
  if (typeof localStorage !== 'undefined') return localStorage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return null;
}

export function getAuthToken(): string | null {
  return tokenStorage()?.getItem(AUTH_TOKEN_KEY) ?? null;
}

export function setAuthToken(token: string | null) {
  const storage = tokenStorage();
  if (!storage) return;
  if (token) storage.setItem(AUTH_TOKEN_KEY, token);
  else storage.removeItem(AUTH_TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError('Сервер недоступен. Перезагрузите страницу или проверьте, что бэкенд запущен.', 0);
  }
  const text = await res.text();
  let data: (T & { message?: string }) | undefined;
  if (text) {
    try {
      data = JSON.parse(text) as T & { message?: string };
    } catch {
      throw new ApiError(`Сервер вернул некорректный ответ (${res.status}). Перезагрузите страницу.`, res.status);
    }
  }
  if (!res.ok) throw new ApiError(data?.message || `Ошибка запроса (${res.status})`, res.status);
  return data as T;
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const put = <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

export const api = {
  login: (credentials: { login: string; password: string }) => post<{ token: string; role: RoleBase }>('/api/auth/login', credentials),
  logout: () => post<void>('/api/auth/logout'),
  session: () => request<SessionInfo>('/api/me/session'),
  fields: () => request<FieldDefinition[]>('/api/fields'),
  institutions: () => request<Institution[]>('/api/institutions'),
  projects: () => request<Project[]>('/api/projects'),
  dashboard: () => request<DashboardSummary>('/api/stats/summary'),
  projectSummary: () => request<ProjectSummary[]>('/api/stats/projects'),

  clients: (filters: ClientFilters = {}) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== '') params.set(k, String(v));
    return request<Paginated<Client>>(`/api/clients?${params.toString()}`);
  },
  checkUik: (uik: string) => request<{ duplicate: boolean }>(`/api/clients/check-uik?uik=${encodeURIComponent(uik)}`),
  createClient: (client: Partial<Client> & { uik: string }) => post<Client>('/api/clients', client),
  bulkProject: (ids: string[], code: string) => post<number>('/api/clients/bulk-project', { ids, code }),
  client: (id: string) =>
    request<{
      client: Client;
      events: CrmEvent[];
      tests: HivTest[];
      followups: FollowUp[];
      cases: SupportCase[];
      history: { at: string; who: string; text: string; live?: boolean }[];
    }>(`/api/clients/${id}`),

  events: () => request<CrmEvent[]>('/api/events'),
  createEvent: (event: Omit<CrmEvent, 'id'>) => post<CrmEvent>('/api/events', event),

  tests: (kind?: string, q?: string) => {
    const params = new URLSearchParams();
    if (kind) params.set('kind', kind);
    if (q) params.set('q', q);
    return request<HivTest[]>(`/api/tests?${params.toString()}`);
  },
  createTest: (test: Omit<HivTest, 'id' | 'by'> & { by?: string }) => post<HivTest>('/api/tests', test),
  revealTest: (id: string) => post<{ result: HivTest['result'] }>(`/api/tests/${id}/reveal`),

  followups: () => request<FollowUp[]>('/api/followups'),
  createFollowup: (followup: Omit<FollowUp, 'id' | 'staff'>, planned: string | null) =>
    post<FollowUp>('/api/followups', { followup, planned }),

  cases: () => request<SupportCase[]>('/api/support-cases'),
  supportDecision: (input: { cid: string; testId?: string; decision: SupportCase['decision']; date: string; note?: string }) =>
    post<SupportCase>('/api/support-cases', input),
  addMilestone: (id: string, key: string, date: string) => post<SupportCase>(`/api/support-cases/${id}/milestones`, { key, date }),
  reviewCase: (id: string, decision: 'closed' | 'risk') => post<SupportCase>(`/api/support-cases/${id}/decision`, { decision }),

  corrections: () => request<import('@/types/domain').CorrectionRequest[]>('/api/corrections'),
  requestCorrection: (input: { entity: 'client' | 'test' | 'followup' | 'event'; targetId: string; field: string; value: unknown; reason: string }) =>
    post<import('@/types/domain').CorrectionRequest>('/api/corrections', input),
  decideCorrection: (id: string, decision: 'approved' | 'rejected', note: string) =>
    post<import('@/types/domain').CorrectionRequest>(`/api/corrections/${id}/decision`, { decision, note }),

  tasks: () => request<Task[]>('/api/tasks'),
  createTask: (task: { title: string; project: string; cid?: string | null; type: string; due: string }) => post<Task>('/api/tasks', task),
  assignTask: (task: { title: string; project: string; assignee: string; cid?: string | null; type?: string; due: string }) =>
    post<Task>('/api/tasks/assign', task),
  updateTask: (id: string, task: { title?: string; assignee?: string; due?: string; cancel?: boolean }) => patch<Task>(`/api/tasks/${id}`, task),
  completeTask: (id: string) => post<Task>(`/api/tasks/${id}/complete`),
  commentTask: (id: string, text: string) => post<Task>(`/api/tasks/${id}/comments`, { text }),

  kits: () => request<{ catalog: (import('@/types/domain').KitDefinition & { available: number })[]; issues: KitIssue[] }>('/api/kits'),
  issueKit: (kit: Omit<KitIssue, 'id' | 'by'>) => post<KitIssue>('/api/kits/issues', kit),

  skills: () => request<SkillRecord[]>('/api/skills'),
  setSkill: (skill: string, status: SkillRecord['status'], note: string) => put<SkillRecord>('/api/skills', { skill, status, note }),

  worklog: (month?: string, all = false) => {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (all) params.set('all', 'true');
    return request<Omit<WorkRecord, 'cid'>[]>(`/api/worklog?${params.toString()}`);
  },

  roleRecords: <T = Record<string, unknown>>(kind: string) => request<T[]>(`/api/role-records/${kind}`),
  saveTrip: (trip: Omit<Trip, 'id' | 'status' | 'by' | 'hours' | 'tests'>, id?: string) => post<Trip>('/api/trips', { trip, id }),
  reportTrip: (id: string, report: { tests: number; hours: number; note?: string }) => post<Trip>(`/api/trips/${id}/report`, report),
  reviewTrip: (id: string, approved: boolean, note: string) => post<Trip>(`/api/trips/${id}/review`, { approved, note }),
  createAppointment: (appointment: Omit<Appointment, 'id' | 'status' | 'by'>) => post<Appointment>('/api/appointments', appointment),
  saveConsultation: (consultation: Omit<Consultation, 'id' | 'by'>, id?: string) => post<Consultation>('/api/consultations', { consultation, id }),

  inventory: () =>
    request<{
      kits: (import('@/types/domain').KitDefinition & { available: number })[];
      goods: (import('@/types/domain').Good & { available: number })[];
      recipes: import('@/types/domain').KitRecipe[];
      issues: (KitIssue & { recipient: string })[];
    }>('/api/inventory'),
  addSupply: (supply: { kind: 'kit' | 'good'; item: string; quantity: number; supplier: string; date: string; note?: string }) =>
    post<import('@/types/domain').StockMove>('/api/supplies', supply),
  cancelSupply: (kind: 'kit' | 'good', id: string) => post<import('@/types/domain').StockMove>(`/api/supplies/${id}/cancel`, { kind }),
  assembleKit: (kit: string, quantity: number) => post<import('@/types/domain').Assembly>('/api/assemblies', { kit, quantity }),
  saveKit: (kit: { name: string; parts: { good: string; qty: number }[] }, id?: string) =>
    post<import('@/types/domain').KitDefinition>('/api/kits/catalog', { kit, id }),
  saveGood: (name: string, unit: string) => post<import('@/types/domain').Good>('/api/goods', { name, unit }),

  rates: () => request<import('@/types/domain').RatePlan[]>('/api/rates'),
  setRate: (rate: { project: string; kind: WorkKind; rate: number; unit?: string }) => put<import('@/types/domain').RatePlan>('/api/rates', rate),
  addLabor: (labor: { project: string; assignee: string; title: string; kind: WorkKind; quantity: number; date: string }) =>
    post<WorkRecord>('/api/worklog', labor),
  saveContact: (contact: { project: string; name: string; institution: string; phone?: string; note?: string }) =>
    post<import('@/types/domain').InstitutionContact>('/api/contacts', contact),

  saveProject: (project: { name: string; short: string; budget: number; status: Project['status'] }, id?: string) =>
    post<Project>('/api/projects', { project, id }),
  team: () => request<UserProfile[]>('/api/team'),
  saveUser: (user: Omit<UserProfile, 'id' | 'firstLogin'> & { id?: string }) => post<UserProfile>('/api/team', user),

  adminRoles: () => request<RoleDefinition[]>('/api/admin/roles'),
  saveRole: (role: { name: string; base: RoleBase; active: boolean }, id?: string) => post<RoleDefinition>('/api/admin/roles', { role, id }),
  roleGrants: (id: string) => request<FieldGrants>(`/api/admin/roles/${id}/grants`),
  setFieldGrant: (roleId: string, form: GrantForm, key: string, level: GrantLevel) => put<boolean>('/api/admin/grants', { roleId, form, key, level }),
  setRoleCapability: (roleId: string, permission: string, enabled: boolean) => put<RoleDefinition>('/api/admin/capabilities', { roleId, permission, enabled }),
  saveAsset: (asset: { name: string; inventory: string; user: string; note?: string }) => post<import('@/types/domain').Asset>('/api/admin/assets', asset),
  createToken: (name: string) => post<import('@/types/domain').ApiToken>('/api/admin/tokens', { name }),
  revokeToken: (id: string) => post<import('@/types/domain').ApiToken>(`/api/admin/tokens/${id}/revoke`),

  leads: () => request<Lead[]>('/api/leads'),
  saveLead: (lead: Omit<Lead, 'id' | 'date' | 'by'>, id?: string) => post<Lead>('/api/leads', { lead, id }),
  addDonation: (donation: Omit<Donation, 'id' | 'by'>) => post<Donation>('/api/donations', donation),
  saveCampaign: (campaign: { title: string; body: string; segment: Campaign['segment'] }) => post<Campaign>('/api/campaigns', campaign),
  campaignRecipients: (id: string) => request<{ name: string; email: string }[]>(`/api/campaigns/${id}/recipients`),
  simulateCampaign: (id: string) => post<Campaign>(`/api/campaigns/${id}/send`),
  fundSummary: () => request<{ leads: number; won: number; total: number; projects: ProjectSummary[] }>('/api/fundraising/summary'),

  exportReport: (format: 'json' | 'csv' | 'xml') => request<{ content: string; mime: string }>(`/api/reports?format=${format}`),
};
