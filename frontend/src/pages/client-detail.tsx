import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Check, Eye, EyeOff, Info, Lock, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, DEMO_TODAY, fmt, fmtDateTime } from '@/lib/utils';
import { useRolePath } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { EVENT_TYPES, FIELD_DEFINITIONS, PAV, STAGES, TEST_KINDS, TEST_RESULTS } from '@/mocks/seed';
import { Breadcrumbs, QuickActions } from '@/components/layout';
import { Button, EmptyState, Pill, Section, StatusPill, Timeline, WrapTable } from '@/components/ui';
import type { HivTest } from '@/types/domain';

const TABS = [
  { key: 'overview', label: 'Обзор' },
  { key: 'events', label: 'Мероприятия' },
  { key: 'tests', label: 'Тесты' },
  { key: 'followups', label: 'Сопровождение' },
  { key: 'history', label: 'История изменений' },
] as const;

export function ResultCell({ test }: { test: HivTest }) {
  const can = useSession((s) => s.can);
  const { revealedTests, revealTest, hideTest, toast } = useUi();
  const mutation = useMutation({
    mutationFn: () => api.revealTest(test.id),
    onSuccess: (data) => {
      if (data.result) {
        revealTest(test.id, data.result);
        toast({ title: 'Просмотр записан в журнал', sub: `тест от ${fmt(test.date)}`, tone: 'info' });
      }
    },
    onError: (e) => toast({ title: 'Нет доступа', sub: (e as Error).message, tone: 'bad' }),
  });

  if (!can('hiv_test', 'result')) return null;
  const revealed = revealedTests.get(test.id);
  const resultKey = revealed ?? test.result;
  const [label, tone] = resultKey ? (TEST_RESULTS[resultKey] ?? [resultKey, 'gray']) : ['', 'gray'];

  return (
    <span className="inline-flex items-center gap-2">
      {revealed ? <Pill label={label} tone={tone as never} /> : <span className="font-mono tracking-[0.25em] text-ink-3 select-none" aria-label="Скрыто">••••••</span>}
      <Button className="h-7 px-2 text-[0.75rem]" aria-pressed={!!revealed} disabled={mutation.isPending} onClick={() => (revealed ? hideTest(test.id) : mutation.mutate())}>
        {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        {revealed ? 'Скрыть' : 'Показать'}
      </Button>
    </span>
  );
}

export function ClientDetailPage() {
  const params = useParams({ strict: false }) as { clientId: string; tab?: string };
  const { clientId, tab = 'overview' } = params;
  const can = useSession((s) => s.can);
  const session = useSession((s) => s.session);
  const openModal = useUi((s) => s.openModal);
  const rp = useRolePath();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const { data: fields = [] } = useQuery({ queryKey: ['fields'], queryFn: api.fields });
  const { data, isLoading, error } = useQuery({ queryKey: ['client', clientId], queryFn: () => api.client(clientId) });

  if (isLoading) return <div className="p-6 text-ink-3">Загружаем карточку…</div>;
  if (error || !data) {
    return (
      <div>
        <Breadcrumbs clientId={clientId} uik="—" />
        <EmptyState title="Такой карточки нет" text="Возможно, клиент исключён из ваших проектов или ссылка устарела." cta={<Link to={rp('/clients') as never} className="btn">Ко всем клиентам</Link>} />
      </div>
    );
  }

  const { client: c, events, tests, followups, cases, history } = data;
  const inst = institutions.find((i) => i.id === c.inst);
  const activeTab = TABS.some((t) => t.key === tab) ? tab : 'overview';
  const activeCase = cases.find((r) => r.status === 'active');
  const isSupportOpen = !cases.length || !!activeCase;

  const renderFieldValue = (key: string, extra?: boolean) => {
    const raw = extra ? c.extra?.[key] : (c as unknown as Record<string, unknown>)[key];
    if (raw === null || raw === undefined || raw === '') return '';
    const def = FIELD_DEFINITIONS.find((f) => f.key === key);
    if (def?.options) return def.options.find((o) => o.value === raw)?.label ?? String(raw);
    if (key === 'pav') return PAV[String(raw)] ?? String(raw);
    return String(raw);
  };

  return (
    <div>
      <Breadcrumbs clientId={c.id} uik={c.uik} />
      <div className="px-6 max-sm:px-4 pt-5 pb-10 animate-rise">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-mono text-[1.5rem] leading-8 font-semibold tracking-[-0.02em]">{c.uik}</h1>
              <StatusPill status={c.status} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-ink-3">
              <span>Системный ID <span className="font-mono text-ink-2">{c.sys}</span></span>
              <span>Добавлен <span className="text-ink-2">{fmt(c.created)}</span></span>
              <span>Учреждение <span className="text-ink-2">{inst?.name ?? 'Без учреждения'}</span></span>
            </div>
          </div>
          <QuickActions cid={c.id} />
        </div>

        <div className="mt-5 max-w-full overflow-x-auto">
          <div className="seg" role="tablist" aria-label="Разделы карточки">
            {TABS.map((t) => {
              const count = t.key === 'events' ? events.length : t.key === 'tests' ? tests.length : t.key === 'followups' ? followups.length : undefined;
              return (
                <Link key={t.key} role="tab" to={rp(`/clients/${c.id}/${t.key}`) as never} aria-selected={activeTab === t.key}>
                  {t.label}
                  {count != null && <span className="text-ink-3 tabular-nums">{count}</span>}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="mt-5 animate-rise" role="tabpanel">
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-5">
              {session?.ops.includes('outreach') && (
                <Section title="Работа с клиентом">
                  <div className="flex flex-wrap gap-2 p-4">
                    <Button onClick={() => openModal('task', { cid: c.id })}>Новая задача</Button>
                    <Button onClick={() => openModal('kit', { cid: c.id })}>Выдать набор</Button>
                    <Button onClick={() => openModal('correction', { cid: c.id })}>Запросить исправление</Button>
                    {session.projects.includes('support') && !activeCase && <Button onClick={() => openModal('supportDecision', { cid: c.id })}>Предложить сопровождение</Button>}
                  </div>
                </Section>
              )}
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem] items-start">
                <div className="flex flex-col gap-5 min-w-0">
                  <Section title="Последние записи" right={events.length ? <Link to={rp(`/clients/${c.id}/events`) as never} className="btn btn-ghost h-7 px-2">Все →</Link> : undefined}>
                    {events.length ? (
                      <ul>
                        {[...events].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((e) => {
                          const p = e.participants.find((x) => x.cid === c.id);
                          return (
                            <li key={e.id} className="grid grid-cols-[5.25rem_minmax(0,1fr)_auto] max-sm:grid-cols-1 gap-x-4 gap-y-1 px-4 py-3 border-b border-line last:border-0">
                              <time className="text-ink-3 tabular-nums">{fmt(e.date)}</time>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 font-medium">
                                  <i className="w-2 h-2 rounded-[0.1875rem]" style={{ background: EVENT_TYPES[e.type]?.c }} />
                                  {EVENT_TYPES[e.type]?.label}
                                </div>
                                <div className="mt-0.5 text-ink-3 truncate">{institutions.find((i) => i.id === e.inst)?.name ?? 'Без учреждения'} · {e.staff} · {e.topic}</div>
                              </div>
                              <div>{e.type === 'rehab_group' && (p?.transferred ? <Pill label="Вывезен на группу" tone="ok" /> : <Pill label="Не вывозился" />)}</div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <EmptyState title="Записей пока нет" text="Добавьте консультацию, группу или выезд, и они появятся здесь." cta={<Button onClick={() => openModal('event', { cid: c.id })}><Plus className="w-4 h-4" />Новая запись</Button>} />
                    )}
                  </Section>

                  <Section title="Тесты" right={<span className="flex items-center gap-1.5 text-[0.75rem] text-ink-3"><Lock className="w-3.5 h-3.5" />Результат открывается по кнопке</span>}>
                    {tests.length ? (
                      <div>
                        {[...tests].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((t) => (
                          <div key={t.id} className="grid grid-cols-[5.25rem_minmax(0,1fr)_auto] max-sm:grid-cols-1 items-center gap-x-4 gap-y-1.5 px-4 py-3 border-b border-line last:border-0">
                            <time className="text-ink-3 tabular-nums">{fmt(t.date)}</time>
                            <div className="min-w-0">
                              <div className="font-medium">{TEST_KINDS[t.kind]}, экспресс-тест</div>
                              <div className="text-ink-3">{t.by}{t.window ? ' · возможен период окна' : ''}</div>
                            </div>
                            <ResultCell test={t} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyState title="Тестов нет" text={c.projects.some((p) => p.code === 'hiv_testing') ? 'Внесите первый тест: кто провёл, дата, результат.' : 'Клиент не в проекте тестирования.'} />
                    )}
                  </Section>
                </div>

                <div className="flex flex-col gap-5">
                  <Section title="Данные клиента" right={session?.ops.includes('outreach') ? <Button variant="ghost" className="h-7 px-2" onClick={() => openModal('correction', { cid: c.id })}>Исправление через руководителя</Button> : undefined}>
                    <div className="px-4 py-1">
                      {fields.filter((f) => can('client', f.key)).map((f) => {
                        const val = renderFieldValue(f.key, f.extra);
                        const writable = can('client', f.key, 'write');
                        return (
                          <div key={f.key} className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 py-2 border-b border-line last:border-0 min-h-[2.5rem]">
                            <span className="text-ink-3">{f.label}</span>
                            <span className={cn('flex items-center gap-2', !val && 'text-ink-3')}>
                              {val || 'Не указано'}
                              {!writable && <Eye className="ml-auto w-3.5 h-3.5 text-ink-3" />}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </Section>

                  <Section title="Проекты">
                    <ul className="px-4 py-1">
                      {c.projects.map((p) => {
                        const def = projects.find((x) => x.id === p.code);
                        return (
                          <li key={p.code} className="flex items-center gap-3 py-2.5 border-b border-line last:border-0">
                            <i className="w-2 h-2 rounded-[0.1875rem] shrink-0" style={{ background: def?.color }} />
                            <span className="min-w-0 leading-tight">
                              <span className="block truncate">{def?.name ?? p.code}</span>
                              <span className="block text-[0.75rem] text-ink-3">{p.excluded ? `Исключён ${fmt(p.excluded)}` : `С ${fmt(p.enrolled)}`}</span>
                            </span>
                            <span className="ml-auto">{p.excluded ? <Pill label="Исключён" /> : <Pill label="В проекте" tone="ok" />}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </Section>

                  <div className="flex gap-2.5 rounded-xl bg-canvas px-4 py-3 text-ink-2">
                    <Info className="mt-0.5 w-4 h-4 text-ink-3 shrink-0" />
                    <span>Показаны только поля, к которым вам выдан доступ. Если нужно больше, обратитесь к суперадминистратору.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'events' && (
            events.length ? (
              <WrapTable>
                <thead>
                  <tr><th className="th">Дата</th><th className="th">Тип</th><th className="th">Тема</th><th className="th">Учреждение</th><th className="th">Проводил</th><th className="th">Вывоз</th></tr>
                </thead>
                <tbody>
                  {[...events].sort((a, b) => b.date.localeCompare(a.date)).map((e) => {
                    const p = e.participants.find((x) => x.cid === c.id);
                    return (
                      <tr key={e.id} className="hover:bg-sunken">
                        <td className="td tabular-nums">{fmt(e.date)}</td>
                        <td className="td"><span className="inline-flex items-center gap-2"><i className="w-2 h-2 rounded-[0.1875rem]" style={{ background: EVENT_TYPES[e.type]?.c }} />{EVENT_TYPES[e.type]?.label}</span></td>
                        <td className="td">{e.topic}</td>
                        <td className="td">{institutions.find((i) => i.id === e.inst)?.name ?? 'Без учреждения'}</td>
                        <td className="td">{e.staff}</td>
                        <td className="td">{e.type === 'rehab_group' ? (p?.transferred ? <Pill label="Вывезен" tone="ok" /> : <Pill label="Нет" />) : <span className="text-ink-3">Не нужен</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </WrapTable>
            ) : (
              <div className="section"><EmptyState title="Мероприятий нет" text="Запишите клиента на консультацию, группу или выезд." cta={<Button variant="dark" onClick={() => openModal('event', { cid: c.id })}>Новая запись</Button>} /></div>
            )
          )}

          {activeTab === 'tests' && (
            tests.length ? (
              <WrapTable>
                <thead>
                  <tr><th className="th">Дата</th><th className="th">Тест</th><th className="th">Провёл</th><th className="th">Место</th><th className="th">Повторно</th><th className="th">Период окна</th>{can('hiv_test', 'result') && <th className="th">Результат</th>}</tr>
                </thead>
                <tbody>
                  {[...tests].sort((a, b) => b.date.localeCompare(a.date)).map((t) => (
                    <tr key={t.id} className="hover:bg-sunken">
                      <td className="td tabular-nums">{fmt(t.date)}</td>
                      <td className="td font-medium">{TEST_KINDS[t.kind]}</td>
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
              <div className="section"><EmptyState title="Тестов нет" text="Обязательные поля: кто провёл, дата, УИК, результат и комментарий." cta={c.projects.some((p) => p.code === 'hiv_testing') ? <Button variant="dark" onClick={() => openModal('test', { cid: c.id })}>Внести тест</Button> : undefined} /></div>
            )
          )}

          {activeTab === 'followups' && (
            <div className="flex flex-col gap-5">
              {cases.map((r) => (
                <Section
                  key={r.id}
                  title="Путь сопровождения"
                  right={<Pill label={r.status === 'closed' ? 'Завершено' : r.decision === 'refused' ? 'Отказ' : r.decision === 'independent' ? 'Самостоятельно' : r.risk ? 'Риск · контакт продолжается' : 'В сопровождении'} tone={r.status === 'closed' ? 'ok' : r.risk ? 'warn' : 'gray'} />}
                >
                  <div className="p-4">
                    <ol className="flex flex-col gap-3">
                      {r.stages.map((stage) => (
                        <li key={stage.key} className="flex flex-wrap gap-3">
                          <Check className="w-4 h-4 text-ok" />
                          <span>{STAGES.find(([k]) => k === stage.key)?.[1] ?? stage.key}</span>
                          <time className="ml-auto text-ink-3">{fmt(stage.date)}</time>
                        </li>
                      ))}
                    </ol>
                    {r.note && <p className="mt-3 whitespace-pre-wrap">{r.note}</p>}
                    <div className="flex flex-wrap gap-2 mt-4">
                      {r.status === 'active' && r.stages.length < STAGES.length && <Button onClick={() => openModal('milestone', { id: r.id })}>Следующий этап</Button>}
                      {r.status === 'active' && session?.role.base === 'pm' && <Button onClick={() => openModal('caseReview', { id: r.id })}>Решение руководителя</Button>}
                    </div>
                  </div>
                </Section>
              ))}
              {!cases.length && session?.projects.includes('support') && session.ops.includes('outreach') && (
                <div><Button onClick={() => openModal('supportDecision', { cid: c.id })}>Зафиксировать решение о сопровождении</Button></div>
              )}
              {c.planned && followups[0] && (
                <section className="section p-4 flex flex-wrap items-center gap-6">
                  <div className="min-w-[13.75rem] flex-1 max-w-[26.25rem]"><Timeline from={followups[0].date} to={c.planned} today={DEMO_TODAY} /></div>
                  <div className="leading-tight">
                    <div className="text-[0.75rem] text-ink-3">Следующий контакт</div>
                    <div className={cn('mt-1 font-semibold text-[0.9375rem]', c.planned < DEMO_TODAY && 'text-bad')}>{fmt(c.planned)}</div>
                  </div>
                  {isSupportOpen && <Button variant="dark" className="ml-auto" onClick={() => openModal('followup', { cid: c.id })}>Отметить контакт</Button>}
                </section>
              )}
              {followups.length ? (
                <WrapTable>
                  <thead>
                    <tr><th className="th">Дата</th><th className="th">Тип</th>{can('follow_up', 'result') && <th className="th">Результат</th>}{can('follow_up', 'consent') && <th className="th">Согласие</th>}<th className="th">Сотрудник</th></tr>
                  </thead>
                  <tbody>
                    {followups.map((f) => (
                      <tr key={f.id} className="hover:bg-sunken">
                        <td className="td tabular-nums">{fmt(f.date)}</td>
                        <td className="td">{f.type}</td>
                        {can('follow_up', 'result') && <td className="td">{f.result ? <Pill label={f.result} tone={f.result === 'Не удалось связаться' ? 'warn' : f.result === 'Установлен контакт' ? 'ok' : 'gray'} /> : '—'}</td>}
                        {can('follow_up', 'consent') && <td className="td">{f.consent ? <span className="inline-flex items-center gap-1.5 text-ok"><Check className="w-3.5 h-3.5" />Получено</span> : <span className="text-ink-3">Нет</span>}</td>}
                        <td className="td">{f.staff}</td>
                      </tr>
                    ))}
                  </tbody>
                </WrapTable>
              ) : (
                <div className="section"><EmptyState title="Контактов пока нет" text={isSupportOpen ? 'Отметьте первый контакт сопровождения.' : 'Сопровождение завершено.'} /></div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <section className="section">
              <ol>
                {history.map((x, i) => (
                  <li key={i} className={cn('grid grid-cols-[8.25rem_minmax(0,1fr)] max-sm:grid-cols-1 gap-x-4 gap-y-0.5 px-4 py-3 border-b border-line last:border-0', x.live && 'animate-fade-in')}>
                    <time className="text-ink-3 tabular-nums">{x.live ? fmtDateTime(x.at) : fmt(x.at)}</time>
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="font-medium">{x.who}</span>
                      <span className="text-ink-2">{x.text}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="flex items-center gap-1.5 px-4 py-3 border-t border-line text-[0.75rem] text-ink-3">
                <Lock className="w-3.5 h-3.5" />
                Журнал не редактируется. Полный журнал видит суперадминистратор.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
