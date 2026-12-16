import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, DEMO_TODAY, fmt, money } from '@/lib/utils';
import { useRolePath } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { SKILLS, TASK_TYPES } from '@/mocks/seed';
import { Button, EmptyState, GridMetrics, Input, PageHead, Pill, Section, Select, WrapTable } from '@/components/ui';
import { correctionFieldLabel } from './role-shared';

export function TasksPage() {
  const [period, setPeriod] = useState('all');
  const [status, setStatus] = useState('open');
  const openModal = useUi((s) => s.openModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const clients = clientsPage?.items ?? [];
  const rp = useRolePath();

  const completeMutation = useMutation({
    mutationFn: (id: string) => api.completeTask(id),
    onSuccess: () => {
      qc.invalidateQueries();
      toast({ title: 'Задача завершена', sub: 'Запись добавлена в выполненную работу' });
    },
    onError: (e) => toast({ title: 'Не удалось завершить', sub: (e as Error).message, tone: 'bad' }),
  });

  const list = tasks
    .filter((t) => {
      const days = Math.round((new Date(t.due).getTime() - new Date(DEMO_TODAY).getTime()) / 86400000);
      const periodOk =
        period === 'all' ||
        (period === 'overdue' && t.status === 'open' && t.due < DEMO_TODAY) ||
        (period === 'day' && days >= 0 && days < 1) ||
        (period === 'week' && days >= 0 && days < 7) ||
        (period === 'month' && t.due.slice(0, 7) === DEMO_TODAY.slice(0, 7));
      return periodOk && (status === 'all' || t.status === status);
    })
    .sort((a, b) => a.due.localeCompare(b.due));

  return (
    <div>
      <PageHead title="Задачи" actions={<Button variant="dark" onClick={() => openModal('task')}><Plus className="w-4 h-4" />Новая задача</Button>} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <div className="flex flex-wrap gap-3 mb-4">
          <Select className="w-auto" aria-label="Срок" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="all">Все сроки</option>
            <option value="overdue">Просроченные</option>
            <option value="day">День</option>
            <option value="week">Неделя</option>
            <option value="month">Месяц</option>
          </Select>
          <Select className="w-auto" aria-label="Статус" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="open">Открытые</option>
            <option value="done">Выполненные</option>
            <option value="all">Все</option>
          </Select>
        </div>
        {list.length ? (
          <WrapTable>
            <thead><tr><th className="th">Задача</th><th className="th">Клиент / проект</th><th className="th">Срок</th><th className="th">Статус</th><th className="th" /></tr></thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id}>
                  <td className="td"><b>{t.title}</b><div className="text-ink-3 text-[0.75rem]">{TASK_TYPES.find(([k]) => k === t.type)?.[1] ?? t.type}</div></td>
                  <td className="td">
                    {t.cid ? <Link to={rp(`/clients/${t.cid}`) as never} className="font-mono hover:text-accent-ink">{clients.find((c) => c.id === t.cid)?.uik}</Link> : '—'}
                    <div className="text-ink-3">{projects.find((p) => p.id === t.project)?.short}</div>
                  </td>
                  <td className={cn('td tabular-nums', t.status === 'open' && t.due < DEMO_TODAY && 'text-bad')}>{fmt(t.due)}</td>
                  <td className="td"><Pill label={t.status === 'done' ? 'Выполнена' : t.status === 'cancelled' ? 'Отменена' : 'Открыта'} tone={t.status === 'done' ? 'ok' : 'gray'} /></td>
                  <td className="td">
                    <div className="flex gap-2">
                      <Button onClick={() => openModal('taskComment', { id: t.id })}>Комментарии · {t.comments.length}</Button>
                      {t.status === 'open' && <Button onClick={() => completeMutation.mutate(t.id)}>Завершить</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </WrapTable>
        ) : (
          <div className="section"><EmptyState title="Задач нет" text="Измените фильтры или создайте задачу." /></div>
        )}
      </div>
    </div>
  );
}

export function KitsPage() {
  const openModal = useUi((s) => s.openModal);
  const session = useSession((s) => s.session);
  const rp = useRolePath();
  const { data } = useQuery({ queryKey: ['kits'], queryFn: api.kits });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const clients = clientsPage?.items ?? [];

  return (
    <div>
      <PageHead title="Наборы" actions={session?.ops.includes('outreach') ? <Button variant="dark" onClick={() => openModal('kit')}><Plus className="w-4 h-4" />Выдать набор</Button> : undefined} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <p className="text-ink-3 mb-4">Фиксируем получателя и количество каждой выдачи. Остатки общие со складом.</p>
        <GridMetrics items={(data?.catalog ?? []).map((k) => [k.name, <>{k.available} <span className="text-[0.75rem] font-normal text-ink-3">доступно</span></>])} />
        {data?.issues.length ? (
          <WrapTable>
            <thead><tr><th className="th">Дата</th><th className="th">Клиент</th><th className="th">Набор</th><th className="th">Количество</th><th className="th">Проект</th></tr></thead>
            <tbody>
              {data.issues.map((k) => (
                <tr key={k.id}>
                  <td className="td">{fmt(k.date)}</td>
                  <td className="td"><Link className="font-mono hover:text-accent-ink" to={rp(`/clients/${k.cid}`) as never}>{clients.find((c) => c.id === k.cid)?.uik}</Link></td>
                  <td className="td">{data.catalog.find((d) => d.id === k.kit)?.name}</td>
                  <td className="td">{k.quantity}</td>
                  <td className="td">{projects.find((p) => p.id === k.project)?.short}</td>
                </tr>
              ))}
            </tbody>
          </WrapTable>
        ) : (
          <div className="section"><EmptyState title="Выдач пока нет" text="Выдайте первый набор клиенту." /></div>
        )}
      </div>
    </div>
  );
}

export function WorklogPage() {
  const [month, setMonth] = useState(DEMO_TODAY.slice(0, 7));
  const { data: rows = [] } = useQuery({ queryKey: ['worklog', month], queryFn: () => api.worklog(month) });
  const total = rows.reduce((n, w) => n + w.amount, 0);
  return (
    <div>
      <PageHead title="Выполненная работа" actions={<Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <div className="section p-4 mb-5">
          <div className="text-ink-3">{rows.length} записей · фиксация по ставкам проекта</div>
          <div className="text-[1.5rem] font-semibold mt-2">{money(total)}</div>
          <p className="text-ink-3 mt-2">Изменение ставки не пересчитывает уже зафиксированные записи.</p>
        </div>
        {rows.length ? (
          <WrapTable>
            <thead><tr><th className="th">Дата</th><th className="th">Работа</th><th className="th">Сотрудник</th><th className="th">Стоимость</th></tr></thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id}><td className="td">{fmt(w.date)}</td><td className="td">{w.title}</td><td className="td">{w.by}</td><td className="td tabular-nums">{money(w.amount)}</td></tr>
              ))}
            </tbody>
          </WrapTable>
        ) : (
          <div className="section"><EmptyState title="Работы за месяц нет" text="Записи появятся после теста, контакта, мероприятия или завершения задачи." /></div>
        )}
      </div>
    </div>
  );
}

export function SkillsPage() {
  const openModal = useUi((s) => s.openModal);
  const { data: saved = [] } = useQuery({ queryKey: ['skills'], queryFn: api.skills });
  const labels = { planned: 'Планирую', learning: 'Изучаю', ready: 'Применяю' } as const;
  return (
    <div>
      <PageHead title="Навыки" actions={<p className="text-ink-3">Самооценка не является подтверждением квалификации.</p>} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <div className="grid md:grid-cols-2 gap-4">
          {SKILLS.map((skill) => {
            const r = saved.find((s) => s.skill === skill.id);
            const status = r?.status ?? 'planned';
            return (
              <Section key={skill.id} title={skill.name} right={<Button onClick={() => openModal('skill', { id: skill.id })}>Обновить</Button>}>
                <div className="p-4">
                  <Pill label={labels[status]} tone={status === 'ready' ? 'ok' : 'gray'} />
                  <p className="mt-3 text-ink-2 whitespace-pre-wrap">{r?.note || 'Комментариев пока нет'}</p>
                  {r && <p className="text-ink-3 text-[0.75rem] mt-2">Обновлено {fmt(r.date)}</p>}
                </div>
              </Section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CorrectionsPage() {
  const openModal = useUi((s) => s.openModal);
  const session = useSession((s) => s.session);
  const { data: list = [] } = useQuery({ queryKey: ['corrections'], queryFn: api.corrections });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const clients = clientsPage?.items ?? [];
  const labels = { pending: 'Ожидает решения', approved: 'Одобрено', rejected: 'Отклонено' } as const;
  return (
    <div>
      <PageHead title={session?.role.base === 'pm' ? 'Запросы исправлений' : 'Исправления'} actions={session?.ops.includes('outreach') ? <Button variant="dark" onClick={() => openModal('correction')}><Plus className="w-4 h-4" />Новый запрос</Button> : undefined} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <p className="text-ink-3 mb-4">Данные меняются только после решения руководителя проекта.</p>
        {list.length ? (
          <div className="flex flex-col gap-4">
            {list.map((q) => (
              <Section key={q.id} title={`${clients.find((c) => c.id === q.cid)?.uik ?? ''} · ${correctionFieldLabel(q.field)}`} right={<Pill label={labels[q.status]} tone={q.status === 'approved' ? 'ok' : q.status === 'pending' ? 'warn' : 'gray'} />}>
                <div className="p-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div><p className="text-ink-3">Было</p><p className="whitespace-pre-wrap break-words">{String(q.before ?? 'Не указано')}</p></div>
                    <div><p className="text-ink-3">Предлагается</p><p className="whitespace-pre-wrap break-words">{String(q.value ?? 'Не указано')}</p></div>
                  </div>
                  <p className="mt-3 text-ink-2">Причина: {q.reason}</p>
                  {q.reviewNote && <p className="mt-2">Решение руководителя: {q.reviewNote}</p>}
                  {q.status === 'pending' && session?.role.base === 'pm' && (
                    <div className="mt-4"><Button onClick={() => openModal('reviewCorrection', { id: q.id })}>Рассмотреть</Button></div>
                  )}
                </div>
              </Section>
            ))}
          </div>
        ) : (
          <div className="section"><EmptyState title="Запросов нет" text="В карточке клиента нажмите «Исправление через руководителя»." /></div>
        )}
      </div>
    </div>
  );
}
