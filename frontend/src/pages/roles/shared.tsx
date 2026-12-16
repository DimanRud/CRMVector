import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { fmt, money } from '@/lib/utils';
import { useRolePath } from '@/lib/role-path';
import { ROLE_LABELS } from '@/mocks/seed';
import { Button, GridMetrics, Input, Pill } from '@/components/ui';
import { LaborTable, ProjectSummaryTable, RolePage, RoleTable } from '../role-shared';
import type { RoleWorkspace } from './use-role-workspace';
import type { GrantForm } from '@/types/domain';

export function ProjectsSection({ ws }: { ws: RoleWorkspace }) {
  const { session, openModal, projects, filterProps } = ws;
  if (!session) return null;
  return (
    <RolePage title="Проекты" actions={session.ops.includes('projects') ? <Button variant="dark" onClick={() => openModal('project')}><Plus className="w-4 h-4" />Новый проект</Button> : undefined} {...filterProps}>
      <RoleTable
        headers={['Проект', 'Бюджет', 'Статус', '']}
        rows={projects.filter((p) => !ws.project || p.id === ws.project).map((p) => [p.name, money(p.budget), <Pill label={p.status === 'active' ? 'Активен' : 'Завершён'} tone={p.status === 'active' ? 'ok' : 'gray'} />, session.ops.includes('projects') ? <Button onClick={() => openModal('project', { id: p.id })}>Изменить</Button> : null])}
      />
    </RolePage>
  );
}

export function TeamTasksSection({ ws }: { ws: RoleWorkspace }) {
  const { openModal, inScope, tasks, projects, filterProps } = ws;
  return (
    <RolePage title="Задачи команды" actions={<Button variant="dark" onClick={() => openModal('assign-task')}><Plus className="w-4 h-4" />Назначить задачу</Button>} {...filterProps}>
      <RoleTable
        headers={['Задача', 'Исполнитель', 'Проект', 'Срок', 'Статус', '']}
        rows={inScope(tasks).map((t) => [t.title, t.by, projects.find((p) => p.id === t.project)?.short, fmt(t.due), <Pill label={{ open: 'Открыта', done: 'Выполнена', cancelled: 'Отменена' }[t.status]} tone={t.status === 'done' ? 'ok' : 'gray'} />, <div className="flex gap-2"><Button onClick={() => openModal('taskComment', { id: t.id })}>Комментарии · {t.comments.length}</Button>{t.status === 'open' && <Button onClick={() => openModal('edit-task', { id: t.id })}>Изменить</Button>}</div>])}
      />
    </RolePage>
  );
}

export function TripsSection({ ws, mine = false }: { ws: RoleWorkspace; mine?: boolean }) {
  const { base, openModal, inScope, trips, projects, filterProps } = ws;
  const statuses = { planned: 'Запланирован', reported: 'Ждёт проверки', approved: 'Подтверждён' } as const;
  return (
    <RolePage title={mine ? 'Мои выезды' : 'Выезды'} actions={base === 'coord' ? <Button variant="dark" onClick={() => openModal('trip')}><Plus className="w-4 h-4" />Запланировать выезд</Button> : undefined} {...filterProps}>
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

export function ScheduleSection({ ws }: { ws: RoleWorkspace }) {
  const { session, base, openModal, inScope, appointments, clientsPage, filterProps } = ws;
  if (!session) return null;
  return (
    <RolePage title="Расписание" actions={session.ops.includes('schedule') ? <Button variant="dark" onClick={() => openModal('appointment')}><Plus className="w-4 h-4" />Запланировать событие</Button> : undefined} {...filterProps}>
      <RoleTable
        headers={['Событие', 'Когда', 'Ответственный', 'Клиент', 'Статус', '']}
        rows={[...inScope(appointments)].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)).map((r) => [r.title, `${fmt(r.date)} ${r.time}`, r.assignee, clientsPage?.items.find((c) => c.id === r.cid)?.uik ?? '—', <Pill label={r.status === 'done' ? 'Проведено' : 'Запланировано'} tone={r.status === 'done' ? 'ok' : 'gray'} />, base === 'psych' && r.status === 'planned' ? <Button onClick={() => openModal('consultation', { appointment: r.id })}>Провести консультацию</Button> : null])}
      />
    </RolePage>
  );
}

export function TeamSection({ ws }: { ws: RoleWorkspace }) {
  const { session, base, openModal, team, adminRoles, projects } = ws;
  if (!session) return null;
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

export function ContactsSection({ ws }: { ws: RoleWorkspace }) {
  const { openModal, inScope, contacts, filterProps } = ws;
  return (
    <RolePage title="Контакты учреждения" {...filterProps} actions={<Button variant="dark" onClick={() => openModal('contact')}><Plus className="w-4 h-4" />Добавить контакт</Button>}>
      <RoleTable headers={['Контакт', 'Учреждение', 'Телефон', 'Примечание']} rows={inScope(contacts).map((r) => [r.name, r.institution, r.phone, r.note])} />
    </RolePage>
  );
}

export function LaborSection({ ws }: { ws: RoleWorkspace }) {
  const { openModal, month, setMonth, monthRows, filterProps } = ws;
  return (
    <RolePage title="Учёт работы" {...filterProps} actions={<><Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} /><Button variant="dark" onClick={() => openModal('labor')}><Plus className="w-4 h-4" />Добавить работу</Button></>}>
      <p className="text-ink-3 mb-4">Количество и ставка фиксируются в записи; изменение ставки не меняет уже учтённую работу.</p>
      <LaborTable rows={monthRows} />
    </RolePage>
  );
}

export function RatesSection({ ws }: { ws: RoleWorkspace }) {
  const { openModal, inScope, rates, projects, filterProps } = ws;
  return (
    <RolePage title="Ставки" {...filterProps} actions={<Button variant="dark" onClick={() => openModal('rate')}><Plus className="w-4 h-4" />Добавить / изменить</Button>}>
      <p className="text-ink-3 mb-4">Новая ставка применяется к следующим записям.</p>
      <RoleTable headers={['Проект', 'Тип', 'Ставка', 'Единица']} rows={inScope(rates).map((r) => [projects.find((p) => p.id === r.project)?.short, r.kind, money(r.rate), r.unit])} />
    </RolePage>
  );
}

export function PayrollSection({ ws }: { ws: RoleWorkspace }) {
  const { month, setMonth, monthRows, filterProps } = ws;
  const groups = monthRows.reduce<Record<string, typeof monthRows>>((m, r) => ({ ...m, [r.by]: [...(m[r.by] ?? []), r] }), {});
  return (
    <RolePage title="Стоимость работ" {...filterProps} actions={<Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />}>
      <p className="text-ink-3 mb-4">Демонстрационная сверка. Это не начисление зарплаты и не юридический акт.</p>
      <RoleTable headers={['Сотрудник', 'Записей', 'Итого']} rows={Object.entries(groups).map(([who, list]) => [who, list.length, money(list.reduce((n, r) => n + r.amount, 0))])} />
      <div className="mt-5"><LaborTable rows={monthRows} /></div>
    </RolePage>
  );
}

export function ActsSection({ ws }: { ws: RoleWorkspace }) {
  const { month, setMonth, monthRows, filterProps } = ws;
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

export function ReportsSection({ ws }: { ws: RoleWorkspace }) {
  const { base, openModal, inScope, summary, filterProps } = ws;
  return (
    <RolePage title="Отчёты" {...filterProps} actions={<><Button onClick={() => openModal('export', { format: 'csv' })}>CSV для Excel</Button><Button onClick={() => openModal('export', { format: 'json' })}>JSON</Button><Button onClick={() => openModal('export', { format: 'xml' })}>XML</Button></>}>
      {base === 'warehouse' ? <p className="text-ink-3">Экспорт складских остатков и выдач без медицинских данных.</p> : <><ProjectSummaryTable rows={inScope(summary)} /><p className="text-ink-3 mt-3">CSV открывается в Excel. Экспорт содержит числовые показатели и стоимость работы, без записей психолога.</p></>}
    </RolePage>
  );
}

export function KitCatalogSection({ ws }: { ws: RoleWorkspace }) {
  const { openModal, inventory } = ws;
  if (!inventory) return null;
  return (
    <RolePage title="Составы наборов" filter={false} actions={<Button variant="dark" onClick={() => openModal('kit-template')}><Plus className="w-4 h-4" />Новый набор</Button>}>
      <p className="text-ink-3 mb-4">Изменение рецепта не переписывает историю прошлых сборок.</p>
      <RoleTable headers={['Набор', 'Комплектующие', '']} rows={inventory.kits.map((k) => [k.name, inventory.recipes.find((r) => r.kit === k.id)?.parts.map((p) => `${inventory.goods.find((g) => g.id === p.good)?.name} × ${p.qty}`).join(', ') || 'Не задан', <Button onClick={() => openModal('kit-template', { id: k.id })}>Изменить</Button>])} />
    </RolePage>
  );
}

export function ConsultationsSection({ ws }: { ws: RoleWorkspace }) {
  const { openModal, inScope, consultations, clientsPage, filterProps } = ws;
  const rp = useRolePath();
  return (
    <RolePage title="Консультации" actions={<Button variant="dark" onClick={() => openModal('consultation')}><Plus className="w-4 h-4" />Новая консультация</Button>} {...filterProps}>
      <RoleTable
        headers={['Дата', 'Клиент', 'Запрос', 'Самооценка', '']}
        rows={[...inScope(consultations)].sort((a, b) => b.date.localeCompare(a.date)).map((r) => [fmt(r.date), <Link to={rp(`/clients/${r.cid}`) as never} className="font-mono hover:text-accent-ink">{clientsPage?.items.find((c) => c.id === r.cid)?.uik}</Link>, r.request, r.score ?? '—', <Button onClick={() => openModal('consultation', { id: r.id })}>Открыть / изменить</Button>])}
      />
    </RolePage>
  );
}

export function OverviewHomeSection({ ws, title }: { ws: RoleWorkspace; title: string }) {
  const { inScope, summary, filterProps } = ws;
  return (
    <RolePage title={title} {...filterProps}>
      <GridMetricsRow ws={ws} />
      <p className="text-ink-3 mb-4">Показатели по проектам; один клиент может участвовать в нескольких проектах.</p>
      <ProjectSummaryTable rows={inScope(summary)} />
    </RolePage>
  );
}

function GridMetricsRow({ ws }: { ws: RoleWorkspace }) {
  const { summary, inScope, tasks } = ws;
  return (
    <GridMetrics
      items={[
        ['Проектов', summary.length],
        ['Клиентов в проектах', summary.reduce((n, p) => n + p.clients, 0)],
        ['Открытых задач', inScope(tasks).filter((t) => t.status === 'open').length],
        ['Активное сопровождение', summary.reduce((n, p) => n + p.cases, 0)],
      ]}
    />
  );
}

export const CAPABILITY_LABELS: Record<string, string> = {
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

export const GRANT_FORMS: [GrantForm, [string, string][]][] = [
  ['client', [['gender', 'Пол'], ['age', 'Возраст'], ['social', 'Социальный статус'], ['citizenship', 'Гражданство'], ['region', 'Регион'], ['district', 'Район'], ['pav', 'Участие в ПАВ'], ['phone', 'Телефон'], ['locality', 'Населённый пункт'], ['channel', 'Канал обращения'], ['note', 'Примечание']]],
  ['hiv_test', [['result', 'Результат теста'], ['comment', 'Комментарий теста']]],
  ['follow_up', [['result', 'Результат контакта'], ['consent', 'Согласие']]],
];

function downloadAct(who: string, rows: { date: string; title: string; amount: number }[], month: string) {
  const body = `<!doctype html><meta charset="utf-8"><title>Черновик акта</title><style>body{font:1rem sans-serif;max-width:56.25rem;margin:2.5rem auto;padding:1.25rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:0.625rem;text-align:left}</style><h1>Черновик акта выполненных работ</h1><p>Демонстрационные данные. Не подписан. Реквизиты договора не заполнены.</p><p>Исполнитель: ${who}</p><p>Период: ${month}</p><table><tr><th>Дата</th><th>Работа</th><th>Стоимость</th></tr>${rows.map((r) => `<tr><td>${fmt(r.date)}</td><td>${r.title}</td><td>${money(r.amount)}</td></tr>`).join('')}</table><p>Итого: ${money(rows.reduce((n, r) => n + r.amount, 0))}</p>`;
  const url = URL.createObjectURL(new Blob([body], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'CRM-act-draft.html';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
