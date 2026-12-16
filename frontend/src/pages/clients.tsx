import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import * as Switch from '@radix-ui/react-switch';
import {
  ArrowDown,
  ArrowUp,
  ChevronsLeft,
  ChevronsRight,
  Grid2X2,
  Plus,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn, DEMO_TODAY, fmt, plural } from '@/lib/utils';
import { useRolePath } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { CL_STATUS, INST_TYPE } from '@/mocks/seed';
import { Button, EmptyState, Input, PageHead, Pill, ProjectChip, Segmented, Select, StatusPill, Timeline, WrapTable, demographics, pavLabel } from '@/components/ui';
import type { ClientFilters } from '@/types/domain';

export function ClientsPage() {
  const search = useSearch({ strict: false }) as ClientFilters & { view?: 'table' | 'cards'; stats?: string };
  const navigate = useNavigate();
  const can = useSession((s) => s.can);
  const session = useSession((s) => s.session);
  const { selectedClients, toggleClient, setSelectedClients, openModal } = useUi();
  const rp = useRolePath();

  const filters: ClientFilters = {
    q: search.q ?? '',
    project: search.project ?? '',
    inst: search.inst ?? '',
    status: search.status ?? '',
    sort: search.sort ?? 'last',
    dir: search.dir ?? 'desc',
    page: search.page ?? 1,
    per: search.per ?? 10,
  };
  const view = search.view ?? 'table';
  const showStats = search.stats !== 'off';

  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: api.events });
  const { data: tests = [] } = useQuery({ queryKey: ['tests', 'all'], queryFn: () => api.tests() });
  const { data, isLoading, isPlaceholderData } = useQuery({
    queryKey: ['clients', filters],
    queryFn: () => api.clients(filters),
    placeholderData: keepPreviousData,
  });

  const setParams = (patch: Record<string, unknown>) => {
    navigate({ to: rp('/clients') as never, search: { ...search, ...patch, page: patch.page ?? 1 } as never, replace: true });
  };

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const pages = data?.pages ?? 1;
  const page = data?.page ?? 1;
  const per = data?.per ?? 10;

  const activeCount = rows.filter((c) => c.status !== 'excluded').length;
  const newIn30 = rows.filter((c) => c.created >= '2026-09-14').length;
  const tests30 = tests.filter((t) => t.date >= '2026-09-14' && t.date <= DEMO_TODAY).length;
  const events30 = events.filter((e) => e.date >= '2026-09-14' && e.date <= DEMO_TODAY).length;

  const allSelected = rows.length > 0 && rows.every((c) => selectedClients.has(c.id));

  const sortBtn = (key: ClientFilters['sort'], label: string) => (
    <button
      className={cn('inline-flex items-center gap-1 hover:text-ink', filters.sort === key && 'text-ink')}
      onClick={() => setParams({ sort: key, dir: filters.sort === key && filters.dir === 'asc' ? 'desc' : 'asc' })}
    >
      {label}
      {filters.sort === key ? (filters.dir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />) : null}
    </button>
  );

  return (
    <div>
      <PageHead title="Клиенты" count={total} />
      <div className="flex flex-wrap items-center gap-2 px-6 max-sm:px-4 py-3 border-b border-line">
        <Segmented
          ariaLabel="Вид списка"
          value={view}
          onChange={(v) => setParams({ view: v })}
          options={[
            { value: 'table', label: (<><Table2 className="w-3.5 h-3.5" />Таблица</>) },
            { value: 'cards', label: (<><Grid2X2 className="w-3.5 h-3.5" />Карточки</>) },
          ]}
        />
        <span className="w-px h-5 bg-line mx-1 max-sm:hidden" />
        <label className="relative w-56 max-sm:w-full">
          <span className="sr-only">Поиск по УИК</span>
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3" />
          <Input type="search" className="h-8 pl-8" placeholder="Поиск по УИК" value={filters.q} onChange={(e) => setParams({ q: e.target.value })} />
        </label>
        <Select className="w-auto h-8" aria-label="Проект" value={filters.project} onChange={(e) => setParams({ project: e.target.value })}>
          <option value="">Все проекты</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
        <Select className="w-auto h-8" aria-label="Учреждение" value={filters.inst} onChange={(e) => setParams({ inst: e.target.value })}>
          <option value="">Все учреждения</option>
          {institutions.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
          <option value="none">Без учреждения</option>
        </Select>
        <Select className="w-auto h-8" aria-label="Статус" value={filters.status} onChange={(e) => setParams({ status: e.target.value })}>
          <option value="">Все статусы</option>
          {Object.entries(CL_STATUS).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <Select className="w-auto h-8" aria-label="Сортировка" value={`${filters.sort}:${filters.dir}`} onChange={(e) => { const [sort, dir] = e.target.value.split(':'); setParams({ sort, dir }); }}>
          <option value="last:desc">Сначала недавние контакты</option>
          <option value="last:asc">Сначала старые контакты</option>
          <option value="uik:asc">УИК по возрастанию</option>
          <option value="uik:desc">УИК по убыванию</option>
          {can('client', 'age') && <option value="age:asc">Возраст по возрастанию</option>}
          {can('client', 'age') && <option value="age:desc">Возраст по убыванию</option>}
          <option value="inst:asc">По учреждению</option>
        </Select>
        {(filters.project || filters.inst || filters.status || filters.q) && (
          <Button variant="ghost" onClick={() => setParams({ project: '', inst: '', status: '', q: '' })}>
            <X className="w-3.5 h-3.5" />
            Сбросить
          </Button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="flex items-center gap-2 text-ink-2 font-medium select-none">
            <span id="stats-label">Статистика</span>
            <Switch.Root
              aria-labelledby="stats-label"
              checked={showStats}
              onCheckedChange={(v) => setParams({ stats: v ? 'on' : 'off' })}
              className="relative h-5 w-9 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-accent"
            >
              <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-surface shadow-xs transition-transform data-[state=checked]:translate-x-[1.125rem]" />
            </Switch.Root>
          </span>
          {session?.ops.includes('outreach') && (
            <Button variant="dark" onClick={() => openModal('client')}>
              <Plus className="w-4 h-4" />
              Новый клиент
              <kbd className="kbd h-[1.125rem] bg-transparent border-surface/25 text-surface/70 ml-0.5 max-sm:hidden">N</kbd>
            </Button>
          )}
        </div>
      </div>

      {showStats && (
        <div className="mx-6 max-sm:mx-4 mt-4 grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl border border-line bg-line overflow-hidden animate-rise">
          {[
            ['Клиентов на странице', activeCount, newIn30 ? `+${newIn30} за месяц` : 'без новых за месяц'],
            ['Тестов за 30 дней', tests30, `всего ${tests.length}`],
            ['Мероприятий за 30 дней', events30, `${events.filter((e) => e.date >= '2026-09-14' && e.type === 'rehab_group').length} реаб. групп`],
            ['Просрочено контактов', data ? rows.filter((c) => c.status === 'overdue').length : 0, 'см. Сопровождение'],
          ].map(([label, value, sub]) => (
            <div key={String(label)} className="bg-surface px-4 py-3.5">
              <div className="text-ink-3 text-[0.75rem] font-medium">{label}</div>
              <div className="mt-1.5 text-[1.375rem] leading-7 font-semibold tracking-[-0.02em] tabular-nums">{value}</div>
              <div className="mt-1 text-[0.75rem] text-ink-3">{sub}</div>
            </div>
          ))}
        </div>
      )}

      <div className="px-6 max-sm:px-4 pt-4 pb-24 animate-rise">
        {isLoading ? (
          <div className="text-ink-3 py-8 text-center">Загружаем клиентов…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-line">
            <EmptyState
              title="Никого не нашли"
              text="Проверьте УИК или сбросьте фильтры. Клиентов из чужих проектов в списке нет."
              cta={<Button onClick={() => setParams({ project: '', inst: '', status: '', q: '' })}>Сбросить фильтры</Button>}
            />
          </div>
        ) : (
          <>
            {view === 'table' ? (
              <WrapTable>
                <thead>
                  <tr>
                    <th className="th w-10 pl-4">
                      <input
                        type="checkbox"
                        className="cb"
                        aria-label="Выбрать всех на странице"
                        checked={allSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = !allSelected && rows.some((c) => selectedClients.has(c.id));
                        }}
                        onChange={(e) => setSelectedClients(e.target.checked ? rows.map((c) => c.id) : [])}
                      />
                    </th>
                    <th className="th">{sortBtn('uik', 'УИК')}</th>
                    {(can('client', 'gender') || can('client', 'age')) && <th className="th">{can('client', 'age') ? sortBtn('age', 'Пол, возраст') : 'Пол'}</th>}
                    <th className="th">{sortBtn('inst', 'Учреждение')}</th>
                    <th className="th">Проекты</th>
                    {can('client', 'pav') && <th className="th">ПАВ</th>}
                    <th className="th">{sortBtn('last', 'Последний контакт')}</th>
                    <th className="th">Статус</th>
                    <th className="th w-8" />
                  </tr>
                </thead>
                <tbody className={isPlaceholderData ? 'opacity-60' : ''}>
                  {rows.map((c) => {
                    const sel = selectedClients.has(c.id);
                    const ex = c.status === 'excluded';
                    return (
                      <tr key={c.id} className={cn('group cursor-pointer transition-colors', sel ? 'bg-accent-soft/70' : 'hover:bg-sunken', ex && 'text-ink-3')} onClick={() => navigate({ to: rp(`/clients/${c.id}`) as never })}>
                        <td className="td w-10 pl-4" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" className="cb" aria-label={`Выбрать ${c.uik}`} checked={sel} onChange={() => toggleClient(c.id)} />
                        </td>
                        <td className="td">
                          <Link to={rp(`/clients/${c.id}`) as never} className={cn('font-mono text-[0.78125rem] font-semibold hover:text-accent-ink', !ex && 'text-ink')} onClick={(e) => e.stopPropagation()}>
                            {c.uik}
                          </Link>
                        </td>
                        {(can('client', 'gender') || can('client', 'age')) && <td className="td text-ink-2">{demographics(c)}</td>}
                        <td className="td">{institutions.find((i) => i.id === c.inst)?.name ?? <span className="text-ink-3">Без учреждения</span>}</td>
                        <td className="td">
                          <div className="flex gap-1">
                            {c.projects.map((p) => {
                              const def = projects.find((x) => x.id === p.code);
                              return <ProjectChip key={p.code} code={p.code} name={def?.short ?? p.code} color={def?.color ?? '#888'} />;
                            })}
                          </div>
                        </td>
                        {can('client', 'pav') && <td className="td">{pavLabel(c.pav)}</td>}
                        <td className="td tabular-nums">{fmt(c.last)}</td>
                        <td className="td"><StatusPill status={c.status} /></td>
                        <td className="td w-8 pr-3 text-ink-3">→</td>
                      </tr>
                    );
                  })}
                </tbody>
              </WrapTable>
            ) : (
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(16.125rem,1fr))]">
                {rows.map((c) => {
                  const inst = institutions.find((i) => i.id === c.inst);
                  const bar = c.status === 'active' ? 'bg-ok' : c.status === 'overdue' ? 'bg-bad' : 'bg-line-strong';
                  return (
                    <Link key={c.id} to={rp(`/clients/${c.id}`) as never} className="group relative overflow-hidden rounded-xl border border-line bg-surface p-4 pb-5 flex flex-col gap-4 transition hover:-translate-y-0.5 hover:shadow-pop">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-semibold shrink-0">{c.uik}</span>
                        <span className="text-ink-3 truncate">{demographics(c)}</span>
                        <span className="ml-auto shrink-0">{c.status === 'overdue' ? <Pill label="Просрочен" tone="warn" /> : <StatusPill status={c.status} />}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {c.projects.map((p) => {
                          const def = projects.find((x) => x.id === p.code);
                          return <ProjectChip key={p.code} code={p.code} name={def?.short ?? p.code} color={def?.color ?? '#888'} />;
                        })}
                      </div>
                      {c.planned ? (
                        <Timeline from={c.last} to={c.planned} today={DEMO_TODAY} />
                      ) : (
                        <p className="text-[0.75rem] text-ink-3 h-[1.8125rem] flex items-end">{c.projects.some((p) => p.code === 'support') ? 'Контакт не запланирован' : 'Не в сопровождении'}</p>
                      )}
                      <div className="mt-auto flex items-center gap-2.5">
                        <span className="grid place-items-center w-8 h-8 rounded-full bg-canvas text-[0.625rem] font-semibold text-ink-2">{inst ? INST_TYPE[inst.type]?.slice(0, 3) : '·'}</span>
                        <span className="min-w-0 leading-tight">
                          <span className="block truncate font-medium">{inst?.name ?? 'Без учреждения'}</span>
                          <span className="block text-[0.75rem] text-ink-3">Контакт {fmt(c.last)}</span>
                        </span>
                        <span className="ml-auto grid place-items-center w-8 h-8 rounded-full bg-ink text-surface">→</span>
                      </div>
                      <span className={cn('absolute inset-x-0 bottom-0 h-[0.1875rem]', bar)} />
                    </Link>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 text-ink-3">
              <label className="flex items-center gap-2">
                Строк на странице
                <Select className="h-8 w-[4.5rem]" value={per} onChange={(e) => setParams({ per: Number(e.target.value) })}>
                  {[10, 20, 50].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="flex items-center gap-1">
                <Button variant="icon" className="h-8" disabled={page === 1} onClick={() => setParams({ page: 1 })} aria-label="Первая страница"><ChevronsLeft className="w-3.5 h-3.5" /></Button>
                <Button variant="icon" className="h-8" disabled={page === 1} onClick={() => setParams({ page: page - 1 })} aria-label="Назад">‹</Button>
                {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                  <Button key={p} variant="icon" className={cn('h-8', p === page && 'bg-accent border-accent text-surface hover:bg-accent')} aria-current={p === page} onClick={() => setParams({ page: p })}>
                    {p}
                  </Button>
                ))}
                <Button variant="icon" className="h-8" disabled={page === pages} onClick={() => setParams({ page: page + 1 })} aria-label="Далее">›</Button>
                <Button variant="icon" className="h-8" disabled={page === pages} onClick={() => setParams({ page: pages })} aria-label="Последняя страница"><ChevronsRight className="w-3.5 h-3.5" /></Button>
              </div>
              <span className="tabular-nums">
                Показаны {total === 0 ? 0 : (page - 1) * per + 1}–{Math.min(total, page * per)} из {total} {plural(total, ['клиента', 'клиентов', 'клиентов'])}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
