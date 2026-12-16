import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { DEMO_TODAY, fmt, fmtDateTime, money } from '@/lib/utils';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { LEAD_STAGES, LEAD_TYPES, ROLE_LABELS, STAGES } from '@/mocks/seed';
import { Button, Field, GridMetrics, Input, Pill, Section, Select } from '@/components/ui';
import { LaborTable, ProjectSummaryTable, RolePage, RoleTable } from './role-shared';
import type { Appointment, Asset, AuditEntry, Campaign, Consultation, Donation, ErrorLogEntry, GrantForm, GrantLevel, InstitutionContact, Lead, StockMove, Trip } from '@/types/domain';

const CAPABILITY_LABELS: Record<string, string> = {
  outreach: 'Работа аутрича',
  tasks: 'Свои задачи',
  manageTasks: 'Задачи команды',
  trips: 'Управление выездами',
  schedule: 'Расписание',
  team: 'Сотрудники',
  contacts: 'Контакты',
  labor: 'Учёт работы',
  reports: 'Отчёты',
  review: 'Решения руководителя',
  projects: 'Проекты',
  consultations: 'Консультации',
  inventory: 'Склад',
  rates: 'Ставки',
  admin: 'Администрирование',
  fund: 'Фандрайзинг',
  fundReports: 'Отчёты фандрайзинга',
  skills: 'Навыки',
};

export function RoleDispatcher({ section }: { section: string }) {
  const session = useSession((s) => s.session);
  const openModal = useUi((s) => s.openModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const [project, setProject] = useState('');
  const [month, setMonth] = useState(DEMO_TODAY.slice(0, 7));
  const [leadType, setLeadType] = useState('all');
  const [grantsRole, setGrantsRole] = useState('outreach');

  const base = session?.role.base;
  const inScope = <T extends { project?: string }>(rows: T[]) => rows.filter((r) => !project || r.project === project);

  const { data: summary = [] } = useQuery({ queryKey: ['project-summary'], queryFn: api.projectSummary, enabled: ['coord', 'pm', 'director', 'admin', 'fund'].includes(base ?? '') });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks });
  const { data: trips = [] } = useQuery({ queryKey: ['role-records', 'trips'], queryFn: () => api.roleRecords<Trip>('trips'), enabled: ['coord', 'pm', 'director', 'admin', 'outreach'].includes(base ?? '') });
  const { data: appointments = [] } = useQuery({ queryKey: ['role-records', 'appointments'], queryFn: () => api.roleRecords<Appointment>('appointments'), enabled: ['coord', 'pm', 'psych', 'outreach', 'admin'].includes(base ?? '') });
  const { data: consultations = [] } = useQuery({ queryKey: ['role-records', 'consultations'], queryFn: () => api.roleRecords<Consultation>('consultations'), enabled: base === 'psych' });
  const { data: receipts = [] } = useQuery({ queryKey: ['role-records', 'receipts'], queryFn: () => api.roleRecords<StockMove>('receipts'), enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: goodsMoves = [] } = useQuery({ queryKey: ['role-records', 'goodsMoves'], queryFn: () => api.roleRecords<StockMove>('goodsMoves'), enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: assemblies = [] } = useQuery({ queryKey: ['role-records', 'assemblies'], queryFn: () => api.roleRecords<{ id: string; kit: string; quantity: number; date: string }>('assemblies'), enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: contacts = [] } = useQuery({ queryKey: ['role-records', 'contacts'], queryFn: () => api.roleRecords<InstitutionContact>('contacts'), enabled: ['coord', 'pm', 'admin'].includes(base ?? '') });
  const { data: assets = [] } = useQuery({ queryKey: ['role-records', 'assets'], queryFn: () => api.roleRecords<Asset>('assets'), enabled: base === 'admin' });
  const { data: tokens = [] } = useQuery({ queryKey: ['role-records', 'tokens'], queryFn: () => api.roleRecords<import('@/types/domain').ApiToken>('tokens'), enabled: base === 'admin' });
  const { data: audit = [] } = useQuery({ queryKey: ['role-records', 'audit'], queryFn: () => api.roleRecords<AuditEntry>('audit'), enabled: base === 'admin' });
  const { data: errors = [] } = useQuery({ queryKey: ['role-records', 'errors'], queryFn: () => api.roleRecords<ErrorLogEntry>('errors'), enabled: base === 'admin' });
  const { data: leads = [] } = useQuery({ queryKey: ['role-records', 'leads'], queryFn: () => api.roleRecords<Lead>('leads'), enabled: base === 'fund' });
  const { data: donations = [] } = useQuery({ queryKey: ['role-records', 'donations'], queryFn: () => api.roleRecords<Donation>('donations'), enabled: base === 'fund' });
  const { data: campaigns = [] } = useQuery({ queryKey: ['role-records', 'campaigns'], queryFn: () => api.roleRecords<Campaign>('campaigns'), enabled: base === 'fund' });
  const { data: fundSummary } = useQuery({ queryKey: ['fund-summary'], queryFn: api.fundSummary, enabled: base === 'fund' });
  const { data: inventory } = useQuery({ queryKey: ['inventory'], queryFn: api.inventory, enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team, enabled: ['coord', 'pm', 'director', 'admin'].includes(base ?? '') });
  const { data: rates = [] } = useQuery({ queryKey: ['rates'], queryFn: api.rates, enabled: ['coord', 'director', 'admin'].includes(base ?? '') });
  const { data: workRows = [] } = useQuery({ queryKey: ['worklog', 'all'], queryFn: () => api.worklog(undefined, true), enabled: ['coord', 'director', 'admin', 'warehouse'].includes(base ?? '') });
  const { data: adminRoles = [] } = useQuery({ queryKey: ['admin-roles'], queryFn: api.adminRoles, enabled: base === 'admin' });
  const { data: roleGrants = {} } = useQuery({ queryKey: ['role-grants', grantsRole], queryFn: () => api.roleGrants(grantsRole), enabled: base === 'admin' });
  const { data: cases = [] } = useQuery({ queryKey: ['cases'], queryFn: api.cases, enabled: ['coord', 'pm', 'admin'].includes(base ?? '') });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }), enabled: ['coord', 'pm', 'psych', 'admin', 'outreach'].includes(base ?? '') });

  const cancelSupply = useMutation({
    mutationFn: ({ kind, id }: { kind: 'kit' | 'good'; id: string }) => api.cancelSupply(kind, id),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Поставка отменена' }); },
    onError: (e) => toast({ title: 'Нельзя отменить', sub: (e as Error).message, tone: 'bad' }),
  });

  const revokeToken = useMutation({
    mutationFn: (id: string) => api.revokeToken(id),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Токен отозван' }); },
  });

  const updateGrant = useMutation({
    mutationFn: ({ roleId, form, key, level }: { roleId: string; form: GrantForm; key: string; level: GrantLevel }) => api.setFieldGrant(roleId, form, key, level),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Права на поле обновлены' }); },
    onError: (e) => toast({ title: 'Ошибка', sub: (e as Error).message, tone: 'bad' }),
  });

  const updateCapability = useMutation({
    mutationFn: ({ roleId, permission, enabled }: { roleId: string; permission: string; enabled: boolean }) => api.setRoleCapability(roleId, permission, enabled),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Полномочия обновлены' }); },
    onError: (e) => toast({ title: 'Ошибка', sub: (e as Error).message, tone: 'bad' }),
  });

  if (!session || !base) return null;
  const filterProps = { project, onProjectChange: setProject };
  const monthRows = inScope(workRows).filter((r) => !month || r.date.startsWith(month));

  if (section === 'role-home') {
    if (base === 'warehouse' && inventory) {
      return (
        <RolePage title="Склад" actions={<Button variant="dark" onClick={() => openModal('supply')}><Plus className="w-4 h-4" />Принять поставку</Button>} filter={false}>
          <GridMetrics items={[['Готовых наборов', inventory.kits.reduce((n, k) => n + k.available, 0)], ['Товарных позиций', inventory.goods.length], ['Выдач сотрудникам', inventory.issues.length], ['Сборок', assemblies.length]]} />
          <RoleTable headers={['Набор', 'Доступно']} rows={inventory.kits.map((k) => [k.name, k.available])} />
        </RolePage>
      );
    }
    if (base === 'psych') {
      const planned = appointments.filter((a) => a.status === 'planned');
      return (
        <RolePage title="Работа психолога" actions={<Button variant="dark" onClick={() => openModal('consultation')}><Plus className="w-4 h-4" />Новая консультация</Button>} filter={false}>
          <GridMetrics items={[['Консультаций', consultations.length], ['Клиентов', new Set(consultations.map((c) => c.cid)).size], ['Запланировано', planned.length], ['За демо-день', consultations.filter((c) => c.date === DEMO_TODAY).length]]} />
          <p className="text-ink-3 mb-4">Записи консультаций видны только проводившему их психологу. Другие роли получают числовые показатели.</p>
          <RoleTable headers={['Ближайшая запись', 'Дата', 'Клиент']} rows={planned.slice(0, 5).map((a) => [a.title, `${fmt(a.date)} ${a.time}`, clientsPage?.items.find((c) => c.id === a.cid)?.uik ?? '—'])} />
        </RolePage>
      );
    }
    if (base === 'fund' && fundSummary) {
      return (
        <RolePage title="Фандрайзинг" actions={<Button variant="dark" onClick={() => openModal('lead')}><Plus className="w-4 h-4" />Новый лид</Button>} filter={false}>
          <GridMetrics items={[['Лидов', fundSummary.leads], ['Успешных', fundSummary.won], ['Пожертвования', money(fundSummary.total)], ['Рассылок', campaigns.length]]} />
          <p className="text-ink-3 mb-4">Лиды и пожертвования отделены от клиентских и медицинских записей.</p>
          <ProjectSummaryTable rows={fundSummary.projects} />
        </RolePage>
      );
    }
    return (
      <RolePage title={base === 'admin' ? 'Обзор системы' : base === 'director' ? 'Обзор фонда' : base === 'pm' ? 'Мои проекты' : 'Работа координатора'} {...filterProps}>
        <GridMetrics items={[['Проектов', summary.length], ['Клиентов в проектах', summary.reduce((n, p) => n + p.clients, 0)], ['Открытых задач', inScope(tasks).filter((t) => t.status === 'open').length], ['Активное сопровождение', summary.reduce((n, p) => n + p.cases, 0)]]} />
        <p className="text-ink-3 mb-4">Показатели по проектам; один клиент может участвовать в нескольких проектах.</p>
        <ProjectSummaryTable rows={inScope(summary)} />
      </RolePage>
    );
  }

  if (section === 'projects') {
    return (
      <RolePage title="Проекты" actions={session.ops.includes('projects') ? <Button variant="dark" onClick={() => openModal('project')}><Plus className="w-4 h-4" />Новый проект</Button> : undefined} {...filterProps}>
        <RoleTable
          headers={['Проект', 'Бюджет', 'Статус', '']}
          rows={projects.filter((p) => !project || p.id === project).map((p) => [p.name, money(p.budget), <Pill label={p.status === 'active' ? 'Активен' : 'Завершён'} tone={p.status === 'active' ? 'ok' : 'gray'} />, session.ops.includes('projects') ? <Button onClick={() => openModal('project', { id: p.id })}>Изменить</Button> : null])}
        />
      </RolePage>
    );
  }

  if (section === 'team-tasks') {
    return (
      <RolePage title="Задачи команды" actions={<Button variant="dark" onClick={() => openModal('assign-task')}><Plus className="w-4 h-4" />Назначить задачу</Button>} {...filterProps}>
        <RoleTable
          headers={['Задача', 'Исполнитель', 'Проект', 'Срок', 'Статус', '']}
          rows={inScope(tasks).map((t) => [t.title, t.by, projects.find((p) => p.id === t.project)?.short, fmt(t.due), <Pill label={{ open: 'Открыта', done: 'Выполнена', cancelled: 'Отменена' }[t.status]} tone={t.status === 'done' ? 'ok' : 'gray'} />, <div className="flex gap-2"><Button onClick={() => openModal('taskComment', { id: t.id })}>Комментарии · {t.comments.length}</Button>{t.status === 'open' && <Button onClick={() => openModal('edit-task', { id: t.id })}>Изменить</Button>}</div>])}
        />
      </RolePage>
    );
  }

  if (section === 'trips' || section === 'my-trips') {
    const statuses = { planned: 'Запланирован', reported: 'Ждёт проверки', approved: 'Подтверждён' } as const;
    return (
      <RolePage title={section === 'my-trips' ? 'Мои выезды' : 'Выезды'} actions={base === 'coord' ? <Button variant="dark" onClick={() => openModal('trip')}><Plus className="w-4 h-4" />Запланировать выезд</Button> : undefined} {...filterProps}>
        <RoleTable
          headers={['Дата / место', 'Проект', 'Бригада', 'Отчёт', 'Статус', '']}
          rows={inScope(trips).map((r) => [
            <>{fmt(r.date)}<br />{r.location}</>,
            projects.find((p) => p.id === r.project)?.short,
            <>{r.staff.join(', ')}<br /><span className="text-ink-3">Водитель: {r.driver}</span></>,
            r.status === 'planned' ? '—' : `${r.tests} тестов · ${r.hours} ч`,
            <Pill label={statuses[r.status]} tone={r.status === 'approved' ? 'ok' : 'gray'} />,
            base === 'outreach' && r.status === 'planned' ? <Button onClick={() => openModal('trip-report', { id: r.id })}>Сдать отчёт</Button> : base === 'coord' && r.status === 'reported' ? <Button onClick={() => openModal('trip-review', { id: r.id })}>Проверить</Button> : base === 'coord' && r.status === 'planned' ? <Button onClick={() => openModal('trip', { id: r.id })}>Изменить</Button> : null,
          ])}
        />
      </RolePage>
    );
  }

  if (section === 'schedule') {
    return (
      <RolePage title="Расписание" actions={session.ops.includes('schedule') ? <Button variant="dark" onClick={() => openModal('appointment')}><Plus className="w-4 h-4" />Запланировать событие</Button> : undefined} {...filterProps}>
        <RoleTable
          headers={['Событие', 'Когда', 'Ответственный', 'Клиент', 'Статус', '']}
          rows={[...inScope(appointments)].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)).map((r) => [r.title, `${fmt(r.date)} ${r.time}`, r.assignee, clientsPage?.items.find((c) => c.id === r.cid)?.uik ?? '—', <Pill label={r.status === 'done' ? 'Проведено' : 'Запланировано'} tone={r.status === 'done' ? 'ok' : 'gray'} />, base === 'psych' && r.status === 'planned' ? <Button onClick={() => openModal('consultation', { appointment: r.id })}>Провести консультацию</Button> : null])}
        />
      </RolePage>
    );
  }

  if (section === 'case-reviews') {
    return (
      <RolePage title="Сопровождение клиентов" {...filterProps}>
        <RoleTable
          headers={['Клиент', 'Этапы', 'Статус', '']}
          rows={cases.map((r) => [clientsPage?.items.find((c) => c.id === r.cid)?.uik ?? r.cid, `${r.stages.length} / ${STAGES.length}`, <Pill label={r.status === 'closed' ? 'Завершено' : r.risk ? 'Риск' : r.status === 'active' ? 'Активно' : r.decision} tone={r.status === 'closed' ? 'ok' : r.risk ? 'warn' : 'gray'} />, r.status === 'active' ? <Button onClick={() => openModal('caseReview', { id: r.id })}>Решение</Button> : null])}
        />
      </RolePage>
    );
  }

  if (section === 'consultations') {
    return (
      <RolePage title="Консультации" actions={<Button variant="dark" onClick={() => openModal('consultation')}><Plus className="w-4 h-4" />Новая консультация</Button>} {...filterProps}>
        <RoleTable
          headers={['Дата', 'Клиент', 'Запрос', 'Самооценка', '']}
          rows={[...inScope(consultations)].sort((a, b) => b.date.localeCompare(a.date)).map((r) => [fmt(r.date), <Link to={`/clients/${r.cid}` as never} className="font-mono hover:text-accent-ink">{clientsPage?.items.find((c) => c.id === r.cid)?.uik}</Link>, r.request, r.score ?? '—', <Button onClick={() => openModal('consultation', { id: r.id })}>Открыть / изменить</Button>])}
        />
      </RolePage>
    );
  }

  if (section === 'psych-dynamics') {
    const rows = (clientsPage?.items ?? [])
      .map((c) => ({ c, records: consultations.filter((r) => r.cid === c.id).sort((a, b) => a.date.localeCompare(b.date)) }))
      .filter((r) => r.records.length > 0);
    return (
      <RolePage title="Динамика клиентов" {...filterProps}>
        <p className="text-ink-3 mb-4">Самооценка 0–10 введена для демонстрации динамики. Это не диагностическая шкала.</p>
        <RoleTable
          headers={['Клиент', 'Консультации', 'Первая / последняя', 'Самооценка по датам']}
          rows={rows.map((r) => [r.c.uik, r.records.length, `${fmt(r.records[0]!.date)} / ${fmt(r.records.at(-1)!.date)}`, r.records.filter((s) => s.score !== null).map((s) => `${fmt(s.date)}: ${s.score}`).join(', ') || 'Не указана'])}
        />
      </RolePage>
    );
  }

  if (section === 'inventory' && inventory) {
    return (
      <RolePage title="Склад" filter={false} actions={<><Button onClick={() => openModal('good')}>Новый товар</Button><Button variant="dark" onClick={() => openModal('supply')}><Plus className="w-4 h-4" />Принять поставку</Button></>}>
        <GridMetrics items={[['Готовых наборов', inventory.kits.reduce((n, k) => n + k.available, 0)], ['Товаров', inventory.goods.length], ['Выдач', inventory.issues.length], ['Собрано', assemblies.reduce((n, a) => n + a.quantity, 0)]]} />
        <Section title="Готовые наборы"><RoleTable headers={['Набор', 'Остаток']} rows={inventory.kits.map((k) => [k.name, k.available])} /></Section>
        <div className="mt-5"><Section title="Комплектующие"><RoleTable headers={['Товар', 'Остаток', 'Единица']} rows={inventory.goods.map((g) => [g.name, g.available, g.unit])} /></Section></div>
      </RolePage>
    );
  }

  if (section === 'supplies') {
    const kits = receipts.filter((r) => !r.assembly).map((r) => ({ ...r, kind: 'kit' as const, name: inventory?.kits.find((k) => k.id === r.kit)?.name ?? r.kit }));
    const goods = goodsMoves.filter((r) => !r.assembly).map((r) => ({ ...r, kind: 'good' as const, name: inventory?.goods.find((g) => g.id === r.good)?.name ?? r.good }));
    return (
      <RolePage title="Поставки" filter={false} actions={<Button variant="dark" onClick={() => openModal('supply')}><Plus className="w-4 h-4" />Принять поставку</Button>}>
        <RoleTable
          headers={['Дата', 'Позиция', 'Количество', 'Поставщик', '']}
          rows={[...kits, ...goods].sort((a, b) => b.date.localeCompare(a.date)).map((r) => [fmt(r.date), r.name ?? '', r.cancelled ? 'Отменена' : r.quantity, r.supplier, !r.cancelled ? <Button onClick={() => cancelSupply.mutate({ kind: r.kind, id: r.id })}>Отменить</Button> : null])}
        />
      </RolePage>
    );
  }

  if (section === 'assembly' && inventory) {
    return (
      <RolePage title="Комплектация" filter={false} actions={<Button variant="dark" onClick={() => openModal('assemble')}><Plus className="w-4 h-4" />Собрать наборы</Button>}>
        <p className="text-ink-3 mb-4">Сборка списывает комплектующие и увеличивает остаток готовых наборов одной операцией.</p>
        <RoleTable headers={['Набор', 'Рецепт']} rows={inventory.recipes.map((r) => [inventory.kits.find((k) => k.id === r.kit)?.name, r.parts.map((p) => `${inventory.goods.find((g) => g.id === p.good)?.name} × ${p.qty}`).join(', ')])} />
        <div className="mt-5"><RoleTable headers={['Дата', 'Набор', 'Количество']} rows={assemblies.map((r) => [fmt(r.date), inventory.kits.find((k) => k.id === r.kit)?.name, r.quantity])} /></div>
      </RolePage>
    );
  }

  if (section === 'kit-catalog' && inventory) {
    return (
      <RolePage title="Составы наборов" filter={false} actions={<Button variant="dark" onClick={() => openModal('kit-template')}><Plus className="w-4 h-4" />Новый набор</Button>}>
        <p className="text-ink-3 mb-4">Изменение рецепта не переписывает историю прошлых сборок.</p>
        <RoleTable headers={['Набор', 'Комплектующие', '']} rows={inventory.kits.map((k) => [k.name, inventory.recipes.find((r) => r.kit === k.id)?.parts.map((p) => `${inventory.goods.find((g) => g.id === p.good)?.name} × ${p.qty}`).join(', ') || 'Не задан', <Button onClick={() => openModal('kit-template', { id: k.id })}>Изменить</Button>])} />
      </RolePage>
    );
  }

  if (section === 'issues' && inventory) {
    return (
      <RolePage title="Выданные наборы" {...filterProps}>
        <RoleTable headers={['Дата', 'Набор', 'Получатель (УИК)', 'Выдал', 'Количество']} rows={inScope(inventory.issues).map((r) => [fmt(r.date), inventory.kits.find((k) => k.id === r.kit)?.name, r.recipient, r.by, r.quantity])} />
      </RolePage>
    );
  }

  if (section === 'team') {
    const canEdit = session.ops.includes('team');
    return (
      <RolePage title="Сотрудники" filter={false} actions={canEdit ? <Button variant="dark" onClick={() => openModal('user')}><Plus className="w-4 h-4" />Добавить сотрудника</Button> : undefined}>
        <RoleTable
          headers={['Сотрудник', 'Роль', 'Проекты', 'Статус', '']}
          rows={team.map((u) => [<>{u.name}<br /><span className="text-ink-3">{u.duties}</span></>, adminRoles.find((r) => r.id === u.role)?.name ?? ROLE_LABELS[u.role] ?? u.role, u.projects.map((p) => projects.find((x) => x.id === p)?.short).join(', '), <Pill label={!u.active ? 'Отключён' : u.firstLogin ? 'Первый вход' : 'Активен'} tone={u.active ? 'ok' : 'gray'} />, canEdit && (base === 'admin' || u.role === 'outreach') ? <Button onClick={() => openModal('user', { id: u.id })}>Изменить</Button> : null])}
        />
      </RolePage>
    );
  }

  if (section === 'contacts') {
    return (
      <RolePage title="Контакты учреждения" {...filterProps} actions={<Button variant="dark" onClick={() => openModal('contact')}><Plus className="w-4 h-4" />Добавить контакт</Button>}>
        <RoleTable headers={['Контакт', 'Учреждение', 'Телефон', 'Примечание']} rows={inScope(contacts).map((r) => [r.name, r.institution, r.phone, r.note])} />
      </RolePage>
    );
  }

  if (section === 'labor') {
    return (
      <RolePage title="Учёт работы" {...filterProps} actions={<><Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} /><Button variant="dark" onClick={() => openModal('labor')}><Plus className="w-4 h-4" />Добавить работу</Button></>}>
        <p className="text-ink-3 mb-4">Количество и ставка фиксируются в записи; изменение ставки не меняет уже учтённую работу.</p>
        <LaborTable rows={monthRows} />
      </RolePage>
    );
  }

  if (section === 'rates') {
    return (
      <RolePage title="Ставки" {...filterProps} actions={<Button variant="dark" onClick={() => openModal('rate')}><Plus className="w-4 h-4" />Добавить / изменить</Button>}>
        <p className="text-ink-3 mb-4">Новая ставка применяется к следующим записям.</p>
        <RoleTable headers={['Проект', 'Тип', 'Ставка', 'Единица']} rows={inScope(rates).map((r) => [projects.find((p) => p.id === r.project)?.short, r.kind, money(r.rate), r.unit])} />
      </RolePage>
    );
  }

  if (section === 'payroll') {
    const groups = monthRows.reduce<Record<string, typeof monthRows>>((m, r) => ({ ...m, [r.by]: [...(m[r.by] ?? []), r] }), {});
    return (
      <RolePage title="Стоимость работ" {...filterProps} actions={<Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />}>
        <p className="text-ink-3 mb-4">Демонстрационная сверка. Это не начисление зарплаты и не юридический акт.</p>
        <RoleTable headers={['Сотрудник', 'Записей', 'Итого']} rows={Object.entries(groups).map(([who, list]) => [who, list.length, money(list.reduce((n, r) => n + r.amount, 0))])} />
        <div className="mt-5"><LaborTable rows={monthRows} /></div>
      </RolePage>
    );
  }

  if (section === 'acts') {
    const people = [...new Set(monthRows.map((r) => r.by))];
    return (
      <RolePage title="Черновики актов" {...filterProps} actions={<Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />}>
        <p className="text-ink-3 mb-4">Данные для подготовки актов по исполнителям. Документы не подписаны, реквизиты договора не заполнены.</p>
        <RoleTable
          headers={['Исполнитель', 'Работ', 'Стоимость', '']}
          rows={people.map((who) => {
            const list = monthRows.filter((r) => r.by === who);
            return [who, list.length, money(list.reduce((n, r) => n + r.amount, 0)), <Button onClick={() => downloadAct(who, list, month)}>Скачать черновик</Button>];
          })}
        />
      </RolePage>
    );
  }

  if (section === 'reports') {
    return (
      <RolePage title="Отчёты" {...filterProps} actions={<><Button onClick={() => openModal('export', { format: 'csv' })}>CSV для Excel</Button><Button onClick={() => openModal('export', { format: 'json' })}>JSON</Button><Button onClick={() => openModal('export', { format: 'xml' })}>XML</Button></>}>
        {base === 'warehouse' ? <p className="text-ink-3">Экспорт складских остатков и выдач без медицинских данных.</p> : <><ProjectSummaryTable rows={inScope(summary)} /><p className="text-ink-3 mt-3">CSV открывается в Excel. Экспорт содержит числовые показатели и стоимость работы, без записей психолога.</p></>}
      </RolePage>
    );
  }

  if (section === 'role-settings') {
    const selected = adminRoles.find((r) => r.id === grantsRole) ?? adminRoles[0];
    const grantForms: [GrantForm, [string, string][]][] = [
      ['client', [['gender', 'Пол'], ['age', 'Возраст'], ['social', 'Социальный статус'], ['citizenship', 'Гражданство'], ['region', 'Регион'], ['district', 'Район'], ['pav', 'Участие в ПАВ'], ['phone', 'Телефон'], ['locality', 'Населённый пункт'], ['channel', 'Канал обращения'], ['note', 'Примечание']]],
      ['hiv_test', [['result', 'Результат теста'], ['comment', 'Комментарий теста']]],
      ['follow_up', [['result', 'Результат контакта'], ['consent', 'Согласие']]],
    ];
    return (
      <RolePage title="Роли и доступы" filter={false} actions={<><Button onClick={() => openModal('role')}>Добавить роль</Button>{selected && <Button variant="dark" onClick={() => openModal('role', { id: selected.id })}>Изменить роль</Button>}</>}>
        <Field id="grantsRole" label="Роль">
          <Select id="grantsRole" className="w-auto" value={selected?.id ?? ''} onChange={(e) => setGrantsRole(e.target.value)}>
            {adminRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        <div className="mt-5">
          <RoleTable
            headers={['Поле', 'Уровень доступа']}
            rows={grantForms.flatMap(([form, fields]) => fields.map(([key, label]) => [
              label,
              <Select className="h-8 w-auto" aria-label={`${label}: доступ`} value={roleGrants[form]?.[key] ?? 'none'} onChange={(e) => updateGrant.mutate({ roleId: selected!.id, form, key, level: e.target.value as GrantLevel })}>
                <option value="none">Нет доступа</option>
                <option value="read">Просмотр</option>
                <option value="write">Запись</option>
              </Select>,
            ]))}
          />
        </div>
        {selected && (
          <div className="mt-5">
            <Section title="Действия роли">
              <div className="p-4 flex flex-wrap gap-4">
                {Object.entries(CAPABILITY_LABELS).map(([op, label]) => (
                  <label key={op} className="inline-flex gap-2 items-center">
                    <input type="checkbox" className="cb" checked={selected.ops.includes(op)} onChange={(e) => updateCapability.mutate({ roleId: selected.id, permission: op, enabled: e.target.checked })} />
                    {label}
                  </label>
                ))}
              </div>
            </Section>
          </div>
        )}
      </RolePage>
    );
  }

  if (section === 'assets') {
    return (
      <RolePage title="Имущество" filter={false} actions={<Button variant="dark" onClick={() => openModal('asset')}><Plus className="w-4 h-4" />Выдать имущество</Button>}>
        <RoleTable headers={['Название', 'Инвентарный №', 'Сотрудник', 'Примечание']} rows={assets.map((r) => [r.name, r.inventory, session.users.find((u) => u.id === r.user)?.name ?? r.user, r.note])} />
      </RolePage>
    );
  }

  if (section === 'tokens') {
    return (
      <RolePage title="API-токены" filter={false} actions={<Button variant="dark" onClick={() => openModal('token')}><Plus className="w-4 h-4" />Создать демо-токен</Button>}>
        <p className="text-ink-3 mb-4">Локальные демонстрационные идентификаторы. Они не дают доступа к API и никуда не отправляются.</p>
        <RoleTable headers={['Название', 'Идентификатор', 'Статус', '']} rows={tokens.map((r) => [r.name, <span className="font-mono">{r.preview}</span>, <Pill label={r.status === 'active' ? 'Активен' : 'Отозван'} tone={r.status === 'active' ? 'ok' : 'gray'} />, r.status === 'active' ? <Button onClick={() => revokeToken.mutate(r.id)}>Отозвать</Button> : null])} />
      </RolePage>
    );
  }

  if (section === 'audit') {
    return (
      <RolePage title="Журнал действий" filter={false}>
        <RoleTable headers={['Когда', 'Кто', 'Действие', 'Объект']} rows={audit.map((r) => [fmtDateTime(r.at), r.who, r.action, <span className="font-mono text-[0.6875rem]">{r.object}</span>])} />
      </RolePage>
    );
  }

  if (section === 'error-log') {
    return (
      <RolePage title="Ошибки" filter={false}>
        <RoleTable headers={['Когда', 'Пользователь', 'Сообщение']} rows={errors.map((r) => [fmtDateTime(r.at), r.by, <span className="break-all">{r.message}</span>])} empty="Ошибок не зарегистрировано" />
      </RolePage>
    );
  }

  if (section === 'leads') {
    const rows = leads.filter((r) => leadType === 'all' || r.type === leadType);
    return (
      <RolePage title="Лиды" filter={false} actions={<Button variant="dark" onClick={() => openModal('lead')}><Plus className="w-4 h-4" />Добавить лида</Button>}>
        <Select className="w-auto mb-5" aria-label="Тип лида" value={leadType} onChange={(e) => setLeadType(e.target.value)}>
          <option value="all">Все типы</option>
          {LEAD_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        <RoleTable headers={['Лид', 'Тип', 'Этап', 'Контакт / согласие', '']} rows={rows.map((r) => [r.name, LEAD_TYPES.find(([k]) => k === r.type)?.[1], LEAD_STAGES.find(([k]) => k === r.stage)?.[1], <>{r.email || r.phone || '—'}<br /><Pill label={r.consent ? 'Есть согласие' : 'Нет согласия'} tone={r.consent ? 'ok' : 'gray'} /></>, <Button onClick={() => openModal('lead', { id: r.id })}>Изменить</Button>])} />
      </RolePage>
    );
  }

  if (section === 'donations') {
    const rows = inScope(donations);
    return (
      <RolePage title="Пожертвования" {...filterProps} actions={<Button variant="dark" onClick={() => openModal('donation')} disabled={!leads.length}><Plus className="w-4 h-4" />Учесть пожертвование</Button>}>
        <GridMetrics items={[['Всего', money(rows.reduce((n, r) => n + r.amount, 0))], ['Записей', rows.length], ['Доноров', new Set(rows.map((r) => r.lead)).size], ['За месяц', money(rows.filter((r) => r.date.startsWith(month)).reduce((n, r) => n + r.amount, 0))]]} />
        <RoleTable headers={['Дата', 'Донор', 'Проект', 'Сумма']} rows={rows.map((r) => [fmt(r.date), leads.find((l) => l.id === r.lead)?.name ?? r.lead, projects.find((p) => p.id === r.project)?.short, money(r.amount)])} />
      </RolePage>
    );
  }

  if (section === 'campaigns') {
    return (
      <RolePage title="Рассылки" filter={false} actions={<Button variant="dark" onClick={() => openModal('campaign')}><Plus className="w-4 h-4" />Новый черновик</Button>}>
        <p className="text-ink-3 mb-4">«Демо-отправка» только меняет локальный статус; настоящих писем нет.</p>
        <RoleTable headers={['Тема', 'Сегмент', 'Статус', '']} rows={campaigns.map((r) => [r.title, r.segment === 'all' ? 'Все с согласием' : LEAD_TYPES.find(([k]) => k === r.segment)?.[1], <Pill label={r.status === 'draft' ? 'Черновик' : 'Демо-отправка'} tone={r.status === 'draft' ? 'gray' : 'ok'} />, <Button onClick={() => openModal('campaign-preview', { id: r.id })}>Открыть</Button>])} />
      </RolePage>
    );
  }

  if (section === 'fund-reports' && fundSummary) {
    return (
      <RolePage title="Результаты фандрайзинга" {...filterProps}>
        <GridMetrics items={[['Лидов', fundSummary.leads], ['Успешных', fundSummary.won], ['Пожертвования', money(fundSummary.total)], ['Рассылки (демо)', campaigns.filter((c) => c.status === 'simulated').length]]} />
        <ProjectSummaryTable rows={inScope(fundSummary.projects)} />
      </RolePage>
    );
  }

  return (
    <RolePage title={ROLE_LABELS[section] ?? section} filter={false}>
      <p className="text-ink-3">Раздел недоступен для текущей роли.</p>
    </RolePage>
  );
}

function downloadAct(who: string, rows: { date: string; title: string; amount: number }[], month: string) {
  const body = `<!doctype html><meta charset="utf-8"><title>Черновик акта</title><style>body{font:1rem sans-serif;max-width:56.25rem;margin:2.5rem auto;padding:1.25rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:0.625rem;text-align:left}</style><h1>Черновик акта выполненных работ</h1><p>Демонстрационные данные. Не подписан. Реквизиты договора не заполнены.</p><p>Исполнитель: ${who}</p><p>Период: ${month}</p><table><tr><th>Дата</th><th>Работа</th><th>Стоимость</th></tr>${rows.map((r) => `<tr><td>${fmt(r.date)}</td><td>${r.title}</td><td>${money(r.amount)}</td></tr>`).join('')}</table><p>Итого: ${money(rows.reduce((n, r) => n + r.amount, 0))}</p>`;
  const url = URL.createObjectURL(new Blob([body], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'CRM-act-draft.html';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
