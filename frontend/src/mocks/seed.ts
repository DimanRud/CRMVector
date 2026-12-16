import { addDaysIso, DEMO_TODAY } from '@/lib/utils';
import { ROLE_CREDENTIALS } from './credentials';
import type {
  CrmEvent,
  FieldDefinition,
  FollowUp,
  HivTest,
  Institution,
  KitDefinition,
  Project,
  RoleBase,
  RoleDefinition,
} from '@/types/domain';
import type { CrmState } from './state';

export const STAFF = ['Тестова А.', 'Петров В.', 'Сидорова Е.'];

export const INSTITUTIONS: Institution[] = [
  { id: 'uf1', name: 'УФИЦ, филиал 1', type: 'ufic' },
  { id: 'uf2', name: 'УФИЦ, филиал 2', type: 'ufic' },
  { id: 'ik7', name: 'ИК, колония 7', type: 'ik' },
  { id: 'liu3', name: 'ЛИУ, больница 3', type: 'liu' },
  { id: 'oth1', name: 'Общественный центр', type: 'other' },
];

export const INST_TYPE: Record<string, string> = {
  ufic: 'УФИЦ',
  ik: 'ИК',
  liu: 'ЛИУ',
  other: 'Другое',
};

export const PROJECTS: Project[] = [
  {
    id: 'hiv_testing',
    name: 'Тестирование на ВИЧ и гепатит С',
    short: 'Тестирование',
    color: 'oklch(0.6 0.15 258)',
    budget: 500000,
    status: 'active',
  },
  {
    id: 'support',
    name: 'Сопровождение',
    short: 'Сопровождение',
    color: 'oklch(0.6 0.13 152)',
    budget: 300000,
    status: 'active',
  },
  {
    id: 'rehab_squad',
    name: 'Реабилитационный отряд',
    short: 'Реаб. отряд',
    color: 'oklch(0.66 0.18 42)',
    budget: 200000,
    status: 'active',
  },
];

export const PAV: Record<string, string> = {
  none: 'Нет',
  consultation: 'Консультация',
  group: 'Группа',
  lecture: 'Лекция',
  rehab: 'Реабилитация',
};

export const SOCIAL = ['Работает', 'Не работает', 'Учится', 'Пенсионер', 'Другое'];
export const GENDER: Record<string, string> = { m: 'М', f: 'Ж' };
export const CL_STATUS: Record<string, [string, string]> = {
  active: ['В проекте', 'ok'],
  overdue: ['Контакт просрочен', 'warn'],
  excluded: ['Исключён', 'gray'],
};

export const EVENT_TYPES: Record<string, { label: string; c: string }> = {
  consultation: { label: 'Консультация', c: 'oklch(0.6 0.15 258)' },
  lecture: { label: 'Лекция', c: 'oklch(0.6 0.15 300)' },
  group: { label: 'Группа взаимопомощи', c: 'oklch(0.6 0.13 152)' },
  patient_school: { label: 'Школа пациентов', c: 'oklch(0.62 0.11 205)' },
  outreach: { label: 'Выезд', c: 'oklch(0.7 0.14 85)' },
  rehab_group: { label: 'Реабилитационная группа', c: 'oklch(0.66 0.18 42)' },
};

export const INST_REQUIRED = ['group', 'outreach', 'rehab_group'];
export const TOPICS = [
  'Профилактика ВИЧ',
  'Профилактика срыва',
  'Зависимость и семья',
  'Приверженность терапии',
  'Гепатит С: обследование',
  'Безопасное поведение',
];
export const TEST_KINDS: Record<string, string> = { hiv: 'ВИЧ', hcv: 'Гепатит С' };
export const TEST_RESULTS: Record<string, [string, string]> = {
  negative: ['Отрицательный', 'gray'],
  positive: ['Положительный', 'info'],
  invalid: ['Недействительный', 'warn'],
};
export const FU_RESULTS = ['Установлен контакт', 'Консультация по телефону', 'Не удалось связаться', 'Направлен в медучреждение'];
export const FU_TYPES = ['Очно', 'По телефону'];

export const FIELD_DEFINITIONS: FieldDefinition[] = [
  {
    key: 'gender',
    label: 'Пол',
    type: 'select',
    options: [
      { value: 'm', label: 'Мужской' },
      { value: 'f', label: 'Женский' },
    ],
    required: false,
  },
  { key: 'age', label: 'Возраст', type: 'number', min: 0, max: 120, required: false },
  {
    key: 'social',
    label: 'Социальный статус',
    type: 'select',
    options: SOCIAL.map((x) => ({ value: x, label: x })),
    required: false,
  },
  { key: 'citizenship', label: 'Гражданство', type: 'text', required: false },
  { key: 'region', label: 'Регион регистрации', type: 'text', required: false },
  { key: 'district', label: 'Район', type: 'text', required: false },
  {
    key: 'pav',
    label: 'Участие в ПАВ',
    type: 'select',
    options: Object.entries(PAV).map(([value, label]) => ({ value, label })),
    required: false,
  },
  { key: 'phone', label: 'Телефон', type: 'tel', extra: true, required: false },
  { key: 'locality', label: 'Населённый пункт', type: 'text', extra: true, required: false },
  {
    key: 'channel',
    label: 'Канал обращения',
    type: 'select',
    extra: true,
    options: [
      { value: 'outreach', label: 'Выезд' },
      { value: 'self', label: 'Самостоятельно' },
      { value: 'referral', label: 'Направление' },
    ],
    required: false,
  },
  { key: 'note', label: 'Примечание', type: 'textarea', extra: true, required: false },
];

export const DEFAULT_RATES = { test: 100, event: 300, followup: 150, task: 200, kit: 0 };
export const DEFAULT_KITS: KitDefinition[] = [
  { id: 'prevention', name: 'Профилактический набор', stock: 40 },
  { id: 'hygiene', name: 'Гигиенический набор', stock: 25 },
];
export const SKILLS = [
  { id: 'testing', name: 'Экспресс-тестирование' },
  { id: 'counseling', name: 'Консультирование' },
  { id: 'support', name: 'Сопровождение клиентов' },
];
export const STAGES: [string, string][] = [
  ['started', 'Взят на сопровождение'],
  ['center', 'Доведён до центра СПИД'],
  ['registered', 'Встал на учёт'],
  ['therapy', 'Начал АРВТ'],
  ['suppressed', 'Неопределяемая нагрузка'],
];
export const TASK_TYPES: [string, string][] = [
  ['contact', 'Связаться с клиентом'],
  ['visit', 'Выезд'],
  ['report', 'Подготовить отчёт'],
  ['other', 'Другое'],
];

export const OUTREACH_GRANTS = {
  client: {
    gender: 'write',
    age: 'write',
    social: 'write',
    citizenship: 'read',
    region: 'write',
    district: 'read',
    pav: 'write',
    phone: 'write',
    locality: 'write',
    channel: 'write',
    note: 'write',
  },
  hiv_test: { result: 'write', comment: 'write' },
  follow_up: { consent: 'write', result: 'write' },
} as const;

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'outreach',
    name: 'Аутрич-сотрудник',
    base: 'outreach',
    pages: ['work', 'clients', 'events', 'tests', 'followups', 'institutions', 'tasks', 'kits', 'worklog', 'skills', 'corrections', 'my-trips', 'schedule'],
    ops: ['outreach', 'tasks', 'skills'],
    active: true,
  },
  {
    id: 'coord',
    name: 'Координатор',
    base: 'coord',
    pages: ['role-home', 'projects', 'team-tasks', 'trips', 'schedule', 'clients', 'events', 'tests', 'followups', 'team', 'contacts', 'labor', 'reports'],
    ops: ['outreach', 'tasks', 'manageTasks', 'trips', 'schedule', 'team', 'contacts', 'labor', 'reports'],
    active: true,
  },
  {
    id: 'pm',
    name: 'Руководитель проекта',
    base: 'pm',
    pages: ['role-home', 'projects', 'reviews', 'case-reviews', 'team-tasks', 'clients', 'team', 'reports'],
    ops: ['tasks', 'manageTasks', 'review', 'projects', 'reports'],
    active: true,
  },
  {
    id: 'psych',
    name: 'Психолог',
    base: 'psych',
    pages: ['role-home', 'consultations', 'psych-dynamics', 'schedule', 'clients', 'tasks'],
    ops: ['tasks', 'consultations'],
    active: true,
  },
  {
    id: 'warehouse',
    name: 'Склад',
    base: 'warehouse',
    pages: ['role-home', 'inventory', 'supplies', 'assembly', 'kit-catalog', 'issues', 'tasks', 'reports'],
    ops: ['tasks', 'inventory', 'reports'],
    active: true,
  },
  {
    id: 'director',
    name: 'Директор',
    base: 'director',
    pages: ['role-home', 'projects', 'team-tasks', 'payroll', 'acts', 'rates', 'reports', 'team'],
    ops: ['tasks', 'manageTasks', 'rates', 'reports'],
    active: true,
  },
  {
    id: 'admin',
    name: 'Суперадминистратор',
    base: 'admin',
    pages: ['role-home', 'projects', 'team', 'role-settings', 'kit-catalog', 'assets', 'tokens', 'audit', 'error-log', 'reports'],
    ops: ['admin', 'projects', 'team', 'reports'],
    active: true,
  },
  {
    id: 'fund',
    name: 'Фандрайзер',
    base: 'fund',
    pages: ['role-home', 'leads', 'donations', 'campaigns', 'fund-reports', 'tasks'],
    ops: ['tasks', 'fund', 'fundReports'],
    active: true,
  },
];

export const ROLE_LABELS: Record<string, string> = {
  'kit-catalog': 'Составы наборов',
  acts: 'Черновики актов',
  'role-home': 'Обзор',
  projects: 'Проекты',
  'team-tasks': 'Задачи команды',
  trips: 'Выезды',
  'my-trips': 'Мои выезды',
  schedule: 'Расписание',
  team: 'Сотрудники',
  contacts: 'Контакты учреждений',
  labor: 'Учёт работы',
  reports: 'Отчёты',
  reviews: 'Исправления',
  'case-reviews': 'Сопровождение',
  consultations: 'Консультации',
  'psych-dynamics': 'Динамика клиентов',
  inventory: 'Склад',
  supplies: 'Поставки',
  assembly: 'Комплектация',
  issues: 'Выданные наборы',
  payroll: 'Стоимость работ',
  rates: 'Ставки',
  'role-settings': 'Роли и доступы',
  assets: 'Имущество',
  tokens: 'API-токены',
  audit: 'Журнал действий',
  'error-log': 'Ошибки',
  leads: 'Лиды',
  donations: 'Пожертвования',
  campaigns: 'Рассылки',
  'fund-reports': 'Результаты фандрайзинга',
  work: 'Моя работа',
  clients: 'Клиенты',
  events: 'Мероприятия',
  tests: 'Тесты',
  followups: 'Сопровождение',
  institutions: 'Учреждения',
  tasks: 'Мои задачи',
  kits: 'Наборы',
  worklog: 'Выполненная работа',
  skills: 'Навыки',
  corrections: 'Мои исправления',
};

export const LEAD_TYPES: [string, string][] = [
  ['individual', 'Частное лицо'],
  ['company', 'Компания'],
  ['grant', 'Грантодатель'],
];
export const LEAD_STAGES: [string, string][] = [
  ['new', 'Новый'],
  ['contact', 'Контакт установлен'],
  ['proposal', 'Предложение'],
  ['won', 'Успешно'],
  ['lost', 'Закрыт без результата'],
];

export function createSeedState(): CrmState {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)]!;
  const shuffle = <T>(a: T[]): T[] => a.map((v) => [rnd(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  const clients: CrmState['clients'] = [];
  for (let i = 1; i <= 26; i++) {
    const roll = rnd();
    const codes =
      roll < 0.32
        ? ['hiv_testing']
        : roll < 0.52
          ? ['hiv_testing', 'support']
          : roll < 0.72
            ? ['rehab_squad']
            : roll < 0.88
              ? ['rehab_squad', 'support']
              : ['support'];
    const inst = codes.includes('rehab_squad') ? pick(['uf1', 'uf2']) : rnd() < 0.3 ? null : pick(['ik7', 'liu3', 'oth1', 'uf1']);
    const created = addDaysIso(DEMO_TODAY, -90 - Math.floor(rnd() * 520));
    clients.push({
      id: 'c' + i,
      uik: 'УИК-' + String(i).padStart(4, '0'),
      sys: Math.floor(rnd() * 0xffff).toString(16).padStart(4, '0') + '…' + Math.floor(rnd() * 0xfff).toString(16).padStart(3, '0'),
      gender: rnd() < 0.68 ? 'm' : 'f',
      age: 19 + Math.floor(rnd() * 42),
      social: pick(SOCIAL),
      citizenship: 'РФ',
      region: 'Регион 1',
      district: 'Район ' + (1 + Math.floor(rnd() * 4)),
      pav: codes.includes('rehab_squad') ? pick(['rehab', 'group']) : pick(['none', 'none', 'consultation', 'lecture']),
      inst,
      extra: {},
      projects: codes.map((code) => ({ code, enrolled: addDaysIso(created, Math.floor(rnd() * 30)), excluded: null })),
      created,
      last: created,
      planned: null,
      status: 'active',
      version: 0,
    });
  }

  const followups: FollowUp[] = [];
  for (const c of clients.filter((c) => c.projects.some((p) => p.code === 'support' && !p.excluded))) {
    let dt = addDaysIso(DEMO_TODAY, -8 - Math.floor(rnd() * 38));
    const n = 1 + Math.floor(rnd() * 3);
    let lastFu: FollowUp | null = null;
    for (let j = 0; j < n && dt <= DEMO_TODAY; j++) {
      lastFu = {
        id: 'f' + followups.length,
        cid: c.id,
        date: dt,
        staff: rnd() < 0.6 ? 'Тестова А.' : pick(STAFF),
        type: pick(FU_TYPES),
        result: pick(FU_RESULTS),
        consent: true,
        comment: '',
      };
      followups.push(lastFu);
      dt = addDaysIso(dt, 9 + Math.floor(rnd() * 12));
    }
    if (lastFu) c.planned = addDaysIso(lastFu.date, 12 + Math.floor(rnd() * 18));
  }

  const tests: HivTest[] = [];
  for (const c of clients.filter((c) => c.projects.some((p) => p.code === 'hiv_testing' && !p.excluded))) {
    const n = 1 + Math.floor(rnd() * 2);
    for (let j = 0; j < n; j++) {
      tests.push({
        id: 't' + tests.length,
        cid: c.id,
        kind: j === 0 ? 'hiv' : pick(['hiv', 'hcv']),
        date: addDaysIso(DEMO_TODAY, -1 - Math.floor(rnd() * 75)),
        by: pick(STAFF),
        inst: c.inst,
        result: rnd() < 0.08 ? 'invalid' : 'negative',
        repeat: j > 0,
        window: rnd() < 0.15,
        comment: '',
      });
    }
  }

  const events: CrmEvent[] = [];
  const eventTypes: CrmEvent['type'][] = [
    'rehab_group', 'consultation', 'lecture', 'group', 'consultation', 'rehab_group', 'outreach', 'patient_school',
    'rehab_group', 'consultation', 'lecture', 'group', 'outreach', 'consultation', 'rehab_group', 'patient_school',
  ];
  eventTypes.forEach((type, k) => {
    const date = addDaysIso(DEMO_TODAY, -(k * 5 + 1 + Math.floor(rnd() * 3)));
    const pool = type === 'rehab_group' ? clients.filter((c) => c.projects.some((p) => p.code === 'rehab_squad' && !p.excluded)) : clients;
    const n = type === 'consultation' ? 1 : 2 + Math.floor(rnd() * 4);
    const parts = shuffle(pool)
      .slice(0, n)
      .map((c) => ({ cid: c.id, inst: c.inst, transferred: type === 'rehab_group' ? rnd() < 0.85 : false }));
    const inst = type === 'rehab_group' ? (parts[0]?.inst || 'uf1') : INST_REQUIRED.includes(type) || rnd() < 0.6 ? pick(INSTITUTIONS).id : null;
    events.push({
      id: 'e' + k,
      type,
      date,
      staff: pick(STAFF),
      inst,
      topic: type === 'rehab_group' ? 'Профилактика срыва' : pick(TOPICS),
      participants: parts,
      count: type === 'lecture' ? parts.length + 8 + Math.floor(rnd() * 14) : parts.length,
      pav: type === 'rehab_group' ? 'rehab' : pick(['none', 'consultation', 'lecture']),
      comment: '',
    });
  });

  const users: CrmState['users'] = ROLE_DEFINITIONS.map((d) => ({
    id: 'user-' + d.id,
    name: d.id === 'outreach' ? STAFF[0]! : ({ coord: 'Координатор Е.', pm: 'Руководитель М.', psych: 'Психолог И.', warehouse: 'Кладовщик Д.', director: 'Директор Н.', admin: 'Администратор С.', fund: 'Фандрайзер О.' }[d.id] ?? d.name),
    role: d.id,
    projects: ['director', 'admin', 'warehouse', 'fund'].includes(d.id) ? PROJECTS.map((p) => p.id) : PROJECTS.slice(0, 2).map((p) => p.id),
    login: ROLE_CREDENTIALS.find((c) => c.role === d.id)?.login ?? 'demo.' + d.id,
    active: true,
    firstLogin: false,
  }));
  users.find((u) => u.role === 'outreach')!.projects = PROJECTS.map((p) => p.id);
  STAFF.slice(1).forEach((name, i) => {
    users.push({ id: 'worker-' + (i + 1), name, role: 'outreach', projects: PROJECTS.map((p) => p.id), login: 'demo.worker' + (i + 1), active: true, firstLogin: false });
  });

  const grants: CrmState['grants'] = {};
  const clinicalBases: RoleBase[] = ['outreach', 'coord', 'pm', 'psych', 'admin'];
  for (const role of ROLE_DEFINITIONS) {
    const base = role.base;
    grants[role.id] =
      base === 'outreach'
        ? structuredClone(OUTREACH_GRANTS)
        : base === 'psych'
          ? { client: { gender: 'read', age: 'read', phone: 'read', locality: 'read' }, hiv_test: {}, follow_up: {} }
          : clinicalBases.includes(base)
            ? {
                client: Object.fromEntries(FIELD_DEFINITIONS.map((f) => [f.key, base === 'coord' ? 'write' : 'read'])),
                hiv_test: { result: base === 'coord' ? 'write' : 'read', comment: base === 'coord' ? 'write' : 'read' },
                follow_up: { result: base === 'coord' ? 'write' : 'read', consent: base === 'coord' ? 'write' : 'read' },
              }
            : { client: {}, hiv_test: {}, follow_up: {} };
  }

  return {
    clients,
    tests,
    events,
    followups,
    cases: [],
    corrections: [],
    tasks: [],
    kits: [],
    skills: [],
    work: [],
    history: {},
    roles: structuredClone(ROLE_DEFINITIONS),
    projectCatalog: structuredClone(PROJECTS),
    users,
    grants,
    ratePlans: PROJECTS.flatMap((p) =>
      Object.entries(DEFAULT_RATES).map(([kind, rate]) => ({ id: `${p.id}:${kind}`, project: p.id, kind, rate, unit: 'за запись' })),
    ),
    goods: [
      { id: 'tests', name: 'Тест-системы', unit: 'шт.', initial: 100 },
      { id: 'gloves', name: 'Перчатки', unit: 'пара', initial: 200 },
      { id: 'hygiene', name: 'Гигиенические принадлежности', unit: 'шт.', initial: 80 },
    ],
    kitCatalog: structuredClone(DEFAULT_KITS),
    recipes: [
      { kit: 'prevention', parts: [{ good: 'tests', qty: 1 }, { good: 'gloves', qty: 1 }] },
      { kit: 'hygiene', parts: [{ good: 'hygiene', qty: 2 }] },
    ],
    trips: [],
    appointments: [],
    consultations: [],
    receipts: [],
    goodsMoves: [],
    assemblies: [],
    contacts: [],
    assets: [],
    tokens: [],
    audit: [],
    errors: [],
    leads: [],
    donations: [],
    campaigns: [],
  };
}
