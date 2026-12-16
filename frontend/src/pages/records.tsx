import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight, Clock, Plus, Search, TriangleAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { addDaysIso, cn, DEMO_TODAY, fmt, plural } from '@/lib/utils';
import { useRolePath } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { EVENT_TYPES, INST_TYPE, TEST_KINDS } from '@/mocks/seed';
import { Button, EmptyState, Input, PageHead, Pill, Segmented, Timeline, WrapTable } from '@/components/ui';
import { ResultCell } from './client-detail';

export function EventsPage() {
  const [period, setPeriod] = useState('90');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const openModal = useUi((s) => s.openModal);
  const session = useSession((s) => s.session);
  const rp = useRolePath();
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: api.events });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const clients = clientsPage?.items ?? [];

  const list = events
    .filter((e) => period === 'all' || e.date >= addDaysIso(DEMO_TODAY, -(Number(period) - 1)))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div>
      <PageHead
        title="Мероприятия"
        count={events.length}
        actions={
          <>
            <Segmented ariaLabel="Период" value={period} onChange={setPeriod} options={[{ value: '30', label: '30 дней' }, { value: '90', label: '90 дней' }, { value: 'all', label: 'Всё время' }]} />
            {session?.ops.includes('outreach') && <Button variant="dark" onClick={() => openModal('event')}><Plus className="w-4 h-4" />Мероприятие</Button>}
          </>
        }
      />
      <div className="px-6 max-sm:px-4 pb-10 animate-rise">
        {Object.entries(EVENT_TYPES).map(([type, def]) => {
          const items = list.filter((e) => e.type === type);
          if (!items.length) return null;
          const rehab = type === 'rehab_group';
          return (
            <div key={type}>
              <div className="flex items-center gap-2 mt-6 mb-2.5">
                <i className="w-2.5 h-2.5 rounded-[0.1875rem]" style={{ background: def.c }} />
                <h2 className="font-semibold text-[0.875rem]">{def.label}</h2>
                <span className="pill h-5 px-1.5 rounded-md bg-canvas text-ink-2 tabular-nums">{items.length}</span>
              </div>
              <WrapTable>
                <thead>
                  <tr><th className="th w-9" /><th className="th">Дата</th><th className="th">Тема</th><th className="th">Учреждение</th><th className="th">Проводил</th><th className="th">Участники</th>{rehab && <th className="th">Вывоз</th>}</tr>
                </thead>
                <tbody>
                  {items.map((e) => {
                    const open = expanded.has(e.id);
                    const tr = e.participants.filter((p) => p.transferred).length;
                    return (
                      <Fragment key={e.id}>
                        <tr className={cn('cursor-pointer hover:bg-sunken', open && 'bg-sunken')} aria-expanded={open} onClick={() => setExpanded((prev) => { const next = new Set(prev); if (next.has(e.id)) next.delete(e.id); else next.add(e.id); return next; })}>
                          <td className="td w-9 pl-3 text-ink-3"><ChevronRight className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-90')} /></td>
                          <td className="td tabular-nums">{fmt(e.date)}</td>
                          <td className="td font-medium">{e.topic}</td>
                          <td className="td">{institutions.find((i) => i.id === e.inst)?.name ?? <span className="text-ink-3">Не указано</span>}</td>
                          <td className="td">{e.staff}</td>
                          <td className="td">
                            <span className="inline-flex items-center gap-2">
                              <span className="inline-flex -space-x-1.5">
                                {e.participants.slice(0, 4).map((p) => (
                                  <i key={p.cid} className="grid place-items-center w-6 h-6 rounded-full ring-2 ring-surface bg-canvas not-italic font-mono text-[0.625rem] font-semibold text-ink-2">
                                    {clients.find((c) => c.id === p.cid)?.uik.slice(-2)}
                                  </i>
                                ))}
                              </span>
                              <span className="tabular-nums text-ink-2">{e.count}</span>
                            </span>
                          </td>
                          {rehab && <td className="td"><Pill label={`${tr} из ${e.participants.length}`} tone={tr === e.participants.length ? 'ok' : 'warn'} /></td>}
                        </tr>
                        {open && (
                          <>
                            {e.participants.map((p) => (
                              <tr key={e.id + p.cid} className="bg-sunken/60 animate-fade-in">
                                <td className="td" />
                                <td className="td" colSpan={2}><Link to={rp(`/clients/${p.cid}`) as never} className="inline-flex items-center gap-2 font-mono font-medium hover:text-accent-ink">→ {clients.find((c) => c.id === p.cid)?.uik}</Link></td>
                                <td className="td text-ink-2">{institutions.find((i) => i.id === p.inst)?.name ?? 'Без учреждения'}</td>
                                <td className="td" /><td className="td" />
                                {rehab && <td className="td">{p.transferred ? <Pill label="Вывезен" tone="ok" /> : <Pill label="Не вывозился" />}</td>}
                              </tr>
                            ))}
                            {e.count > e.participants.length && (
                              <tr className="bg-sunken/60"><td className="td" /><td className="td text-ink-3" colSpan={rehab ? 6 : 5}>Ещё {e.count - e.participants.length} {plural(e.count - e.participants.length, ['слушатель', 'слушателя', 'слушателей'])} без карточки</td></tr>
                            )}
                          </>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </WrapTable>
            </div>
          );
        })}
        {!list.length && <div className="mt-6 rounded-xl border border-line"><EmptyState title="За этот период мероприятий нет" text="Выберите период побольше или добавьте мероприятие." cta={<Button variant="dark" onClick={() => openModal('event')}>Мероприятие</Button>} /></div>}
      </div>
    </div>
  );
}

export function TestsPage() {
  const [kind, setKind] = useState('hiv');
  const [q, setQ] = useState('');
  const openModal = useUi((s) => s.openModal);
  const session = useSession((s) => s.session);
  const rp = useRolePath();
  const can = useSession((s) => s.can);
  const { data: allTests = [] } = useQuery({ queryKey: ['tests', 'all'], queryFn: () => api.tests() });
  const { data: tests = [] } = useQuery({ queryKey: ['tests', kind, q], queryFn: () => api.tests(kind, q) });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const clients = clientsPage?.items ?? [];

  return (
    <div>
      <PageHead
        title="Тесты"
        count={allTests.length}
        actions={
          <>
            <Segmented ariaLabel="Вид теста" value={kind} onChange={setKind} options={Object.entries(TEST_KINDS).map(([k, l]) => ({ value: k, label: (<>{l}<span className="text-ink-3 tabular-nums">{allTests.filter((t) => t.kind === k).length}</span></>) }))} />
            <label className="relative w-56 max-sm:w-full">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3" />
              <Input type="search" className="h-8 pl-8" placeholder="Поиск по УИК" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            {session?.ops.includes('outreach') && <Button variant="dark" onClick={() => openModal('test')} disabled={!can('hiv_test', 'result', 'write')}><Plus className="w-4 h-4" />Внести тест</Button>}
          </>
        }
      />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        {tests.length ? (
          <WrapTable>
            <thead>
              <tr><th className="th">Дата</th><th className="th">УИК</th><th className="th">Провёл</th><th className="th">Место</th><th className="th">Повторно</th><th className="th">Период окна</th>{can('hiv_test', 'result') && <th className="th">Результат</th>}</tr>
            </thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.id} className="hover:bg-sunken">
                  <td className="td tabular-nums">{fmt(t.date)}</td>
                  <td className="td"><Link to={rp(`/clients/${t.cid}/tests`) as never} className="font-mono font-semibold hover:text-accent-ink">{clients.find((c) => c.id === t.cid)?.uik}</Link></td>
                  <td className="td">{t.by}</td>
                  <td className="td">{institutions.find((i) => i.id === t.inst)?.name ?? 'Без учреждения'}</td>
                  <td className="td">{t.repeat ? 'Да' : <span className="text-ink-3">Нет</span>}</td>
                  <td className="td">{t.window ? <Pill label="Возможен" tone="warn" /> : <span className="text-ink-3">Нет</span>}</td>
                  {can('hiv_test', 'result') && <td className="td"><ResultCell test={t} /></td>}
                </tr>
              ))}
            </tbody>
          </WrapTable>
        ) : (
          <div className="rounded-xl border border-line"><EmptyState title="Тестов не нашли" text="Проверьте УИК или переключите вид теста." /></div>
        )}
      </div>
    </div>
  );
}

export function FollowupsPage() {
  const [tab, setTab] = useState('all');
  const navigate = useNavigate();
  const openModal = useUi((s) => s.openModal);
  const can = useSession((s) => s.can);
  const rp = useRolePath();
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: followups = [] } = useQuery({ queryKey: ['followups'], queryFn: api.followups });
  const { data: cases = [] } = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const clients = clientsPage?.items ?? [];

  const isOpen = (cid: string) => {
    const latest = cases.find((r) => r.cid === cid);
    return !latest || latest.status === 'active';
  };
  const stateOf = (planned: string | null) => (!planned ? 'none' : planned < DEMO_TODAY ? 'overdue' : 'waiting');
  const pool = clients.filter((c) => c.projects.some((p) => p.code === 'support' && !p.excluded) && isOpen(c.id));
  const list = pool
    .filter((c) => tab === 'all' || stateOf(c.planned) === tab)
    .sort((a, b) => (a.planned ?? '').localeCompare(b.planned ?? ''));

  return (
    <div>
      <PageHead
        title="Сопровождение"
        count={pool.length}
        actions={
          <Segmented
            ariaLabel="Состояние"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'all', label: (<>Все<span className="pill h-5 px-1.5 rounded-md tabular-nums bg-canvas text-ink-3">{pool.length}</span></>) },
              { value: 'waiting', label: (<>Ждут контакта<span className="pill h-5 px-1.5 rounded-md tabular-nums bg-canvas text-ink-3">{pool.filter((c) => stateOf(c.planned) === 'waiting').length}</span></>) },
              { value: 'overdue', label: (<>Просрочено<span className={cn('pill h-5 px-1.5 rounded-md tabular-nums', pool.some((c) => stateOf(c.planned) === 'overdue') ? 'bg-accent-soft text-accent-ink' : 'bg-canvas text-ink-3')}>{pool.filter((c) => stateOf(c.planned) === 'overdue').length}</span></>) },
            ]}
          />
        }
      />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        {list.length ? (
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(16.75rem,1fr))]">
            {list.map((c) => {
              const st = stateOf(c.planned);
              const last = followups.filter((f) => f.cid === c.id).sort((a, b) => b.date.localeCompare(a.date))[0];
              return (
                <article key={c.id} className="group relative overflow-hidden rounded-xl border border-line bg-surface p-4 pb-5 flex flex-col gap-4 transition hover:-translate-y-0.5 hover:shadow-pop">
                  <div className="flex items-center gap-2">
                    <Link to={rp(`/clients/${c.id}/followups`) as never} className="font-mono font-semibold hover:text-accent-ink">{c.uik}</Link>
                    <span className="text-ink-3">·</span>
                    {st === 'overdue' ? <span className="inline-flex items-center gap-1.5 text-bad font-medium"><TriangleAlert className="w-3.5 h-3.5" />Просрочен</span> : <span className="inline-flex items-center gap-1.5 text-info font-medium"><Clock className="w-3.5 h-3.5" />Ждёт контакта</span>}
                  </div>
                  <p className="text-ink-2 min-h-[2.5rem]">{last ? `${can('follow_up', 'result') && last.result ? last.result + '. ' : ''}${last.type}.` : 'Контактов ещё не было.'}</p>
                  {last && c.planned && <Timeline from={last.date} to={c.planned} today={DEMO_TODAY} />}
                  <div className="mt-auto flex items-center gap-2">
                    <span className="text-ink-3">{last?.staff ?? '—'}</span>
                    <Button className="ml-auto h-8" onClick={() => openModal('followup', { cid: c.id })} disabled={!can('follow_up', 'result', 'write')}>Контакт</Button>
                    <Button variant="dark" className="rounded-full w-8 px-0" onClick={() => navigate({ to: rp(`/clients/${c.id}/followups`) as never })} aria-label={`Открыть ${c.uik}`}>→</Button>
                  </div>
                  <span className={cn('absolute inset-x-0 bottom-0 h-[0.1875rem]', st === 'overdue' ? 'bg-bad' : 'bg-info')} />
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-line"><EmptyState title="Здесь пусто" text={tab === 'overdue' ? 'Просроченных контактов нет. Так держать.' : 'Нет клиентов в этом состоянии.'} /></div>
        )}
      </div>
    </div>
  );
}

export function InstitutionsPage() {
  const navigate = useNavigate();
  const rp = useRolePath();
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: api.events });
  const clients = clientsPage?.items ?? [];

  return (
    <div>
      <PageHead title="Учреждения" count={institutions.length} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        <WrapTable>
          <thead>
            <tr><th className="th">Название</th><th className="th">Тип</th><th className="th">Клиентов</th><th className="th">Мероприятий</th><th className="th">Последнее мероприятие</th><th className="th w-8" /></tr>
          </thead>
          <tbody>
            {institutions.map((i) => {
              const evs = events.filter((e) => e.inst === i.id).sort((a, b) => b.date.localeCompare(a.date));
              return (
                <tr key={i.id} className="group cursor-pointer hover:bg-sunken" onClick={() => navigate({ to: rp('/clients') as never, search: { inst: i.id } as never })}>
                  <td className="td font-medium">{i.name}</td>
                  <td className="td"><Pill label={INST_TYPE[i.type]!} tone={i.type === 'ufic' ? 'accent' : i.type === 'other' ? 'gray' : 'info'} dot={false} /></td>
                  <td className="td tabular-nums">{clients.filter((c) => c.inst === i.id).length}</td>
                  <td className="td tabular-nums">{evs.length}</td>
                  <td className="td tabular-nums">{evs[0] ? fmt(evs[0].date) : <span className="text-ink-3">Не было</span>}</td>
                  <td className="td pr-3 text-ink-3">→</td>
                </tr>
              );
            })}
          </tbody>
        </WrapTable>
        <p className="mt-3 text-ink-3">Нажмите на учреждение, чтобы увидеть его клиентов. Справочник ведёт суперадминистратор.</p>
      </div>
    </div>
  );
}
