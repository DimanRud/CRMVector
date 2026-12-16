import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { DEMO_TODAY, fmt } from '@/lib/utils';
import { useCurrentDate } from '@/lib/use-current-date';
import { useRolePath } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { Button, EmptyState, PageHead, Section } from '@/components/ui';
import { QuickActions } from '@/components/layout';
import type { Client } from '@/types/domain';

function ContactList({ list, overdue }: { list: Client[]; overdue: boolean }) {
  const openModal = useUi((s) => s.openModal);
  const can = useSession((s) => s.can);
  const rp = useRolePath();
  if (!list.length) {
    return (
      <EmptyState
        title={overdue ? 'Просроченных контактов нет' : 'Нет запланированных контактов'}
        text={overdue ? 'Все запланированные даты впереди.' : 'Следующий контакт можно назначить при записи сопровождения.'}
      />
    );
  }
  return (
    <ul>
      {list.map((c) => (
        <li key={c.id} className="flex items-center gap-4 px-4 py-3 border-b border-line last:border-0">
          <Link to={rp(`/clients/${c.id}/followups`) as never} className="font-mono font-semibold hover:text-accent-ink">
            {c.uik}
          </Link>
          <time className={`ml-auto tabular-nums ${overdue ? 'text-bad' : 'text-ink-3'}`}>{fmt(c.planned)}</time>
          <Button className="h-7 px-2" onClick={() => openModal('followup', { cid: c.id })} disabled={!can('follow_up', 'result', 'write') || !can('follow_up', 'consent', 'write')}>
            Контакт
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function WorkPage() {
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard });
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks });
  const { data: corrections = [] } = useQuery({ queryKey: ['corrections'], queryFn: api.corrections });
  const { data: kits } = useQuery({ queryKey: ['kits'], queryFn: api.kits });
  const todayIso = useCurrentDate();
  const rp = useRolePath();

  if (isLoading || !data) return <div className="p-6 text-ink-3">Загружаем показатели…</div>;

  const openTasks = tasks.filter((t) => t.status === 'open');
  const pendingCorrections = corrections.filter((q) => q.status === 'pending');
  const metrics = [
    ['Клиентов в проектах', data.metrics.clients, '/clients'],
    ['Просрочено контактов', data.metrics.overdue, '/followups'],
    ['Тестов за 30 дней', data.metrics.tests, '/tests'],
    ['Мероприятий за 30 дней', data.metrics.events, '/events'],
  ] as const;

  return (
    <div>
      <PageHead title="Моя работа" />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p className="text-ink-3">По назначенным проектам · {fmt(todayIso)}</p>
          <div className="flex flex-wrap gap-2" aria-label="Быстрые действия">
            <QuickActions />
            <Link to={rp('/followups') as never} className="btn">
              Сопровождение
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl border border-line bg-line overflow-hidden mb-5">
          {metrics.map(([label, value, href]) => (
            <Link key={label} to={rp(href) as never} className="bg-surface px-4 py-3.5 hover:bg-sunken transition-colors">
              <div className="text-ink-3 text-[0.75rem] font-medium">{label}</div>
              <div className="mt-1.5 text-[1.375rem] leading-7 font-semibold tabular-nums">{value}</div>
            </Link>
          ))}
        </div>

        <div className="grid gap-5 xl:grid-cols-2 items-start">
          <Section title="Просроченные контакты" right={<Link to={rp('/followups') as never} className="btn btn-ghost h-7 px-2">Все {data.overdue.length}<ChevronRight className="w-3.5 h-3.5" /></Link>}>
            <ContactList list={data.overdue} overdue />
          </Section>
          <Section title="Ближайшие контакты" right={<Link to={rp('/followups') as never} className="btn btn-ghost h-7 px-2">Все {data.upcoming.length}<ChevronRight className="w-3.5 h-3.5" /></Link>}>
            <ContactList list={data.upcoming} overdue={false} />
          </Section>
        </div>

        <div className="mt-5">
          <Section title="Последние записи">
            {data.entries.length ? (
              <ol>
                {data.entries.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 border-b border-line last:border-0">
                    <time className="text-ink-3 tabular-nums">{fmt(entry.date)}</time>
                    <Link to={rp(entry.href) as never} className="font-medium hover:text-accent-ink">
                      {entry.title}
                    </Link>
                    {entry.who && <span className="ml-auto text-ink-3">{entry.who}</span>}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="Записей пока нет" text="Создайте клиента или внесите первую запись." />
            )}
          </Section>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mt-5">
          <Section title="Мои задачи" right={<Link className="btn btn-ghost h-7 px-2" to={rp('/tasks') as never}>Все</Link>}>
            <div className="p-4">
              <b className="text-[1.375rem]">{openTasks.length}</b>
              <p className="text-ink-3 mt-1">{openTasks.filter((t) => t.due < DEMO_TODAY).length} просрочено</p>
            </div>
          </Section>
          <Section title="Запросы исправлений" right={<Link className="btn btn-ghost h-7 px-2" to={rp('/corrections') as never}>Открыть</Link>}>
            <div className="p-4">
              <b className="text-[1.375rem]">{pendingCorrections.length}</b>
              <p className="text-ink-3 mt-1">ожидают руководителя</p>
            </div>
          </Section>
          <Section title="Выдача наборов" right={<Link className="btn btn-ghost h-7 px-2" to={rp('/kits') as never}>Открыть</Link>}>
            <div className="p-4">
              <b className="text-[1.375rem]">{kits?.issues.reduce((n, k) => n + k.quantity, 0) ?? 0}</b>
              <p className="text-ink-3 mt-1">наборов выдано мной</p>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
