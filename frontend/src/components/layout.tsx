import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FlaskConical,
  FolderPlus,
  HelpCircle,
  KeyRound,
  Lock,
  Activity,
  Menu,
  Pencil,
  Plus,
  Search,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { fmt, initials } from '@/lib/utils';
import { useCurrentDate } from '@/lib/use-current-date';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { ROLE_LABELS } from '@/mocks/seed';
import { Button, Select } from './ui';

const PAGE_ICONS: Record<string, typeof Users> = {
  work: Calendar,
  clients: Users,
  events: Calendar,
  tests: FlaskConical,
  followups: Activity,
  institutions: Building2,
  tasks: Calendar,
  kits: FolderPlus,
  worklog: Table2,
  skills: KeyRound,
  corrections: Pencil,
  trips: Calendar,
  'my-trips': Calendar,
  schedule: Calendar,
  'team-tasks': Calendar,
  'role-home': Table2,
  inventory: FolderPlus,
};

export function AppShell({ children }: { children: ReactNode }) {
  const { session, loading, load, switchRole } = useSession();
  const { sidebarOpen, setSidebarOpen, openModal, selectedClients, clearSelectedClients, toast } = useUi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useRouterState({ select: (s) => s.location });
  const [treeOpen, setTreeOpen] = useState(true);
  const [projectFilter, setProjectFilter] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const todayIso = useCurrentDate();

  const { data: dashboard } = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard, enabled: !!session });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects, enabled: !!session });

  useEffect(() => {
    load().catch((e) => toast({ title: 'Ошибка загрузки сессии', sub: (e as Error).message, tone: 'bad' }));
  }, [load, toast]);

  const activeSection = location.pathname.split('/').filter(Boolean)[0] ?? 'work';

  useEffect(() => {
    setSidebarOpen(false);
    clearSelectedClients();
  }, [location.pathname, setSidebarOpen, clearSelectedClients]);

  useEffect(() => {
    if (!session) return;
    const section = location.pathname.split('/').filter(Boolean)[0] ?? 'work';
    if (!session.pages.includes(section)) {
      navigate({ to: (session.role.base === 'outreach' ? '/work' : '/role-home') as never, replace: true });
    }
  }, [session, location.pathname, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 1024) setSidebarOpen(true);
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key === 'Escape') setSidebarOpen(false);
      if (!typing && !useUi.getState().modal && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'n' || e.key === 'т')) {
        if (session?.ops.includes('outreach')) {
          e.preventDefault();
          openModal('client');
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [session, openModal, setSidebarOpen]);

  if (loading || !session) {
    return (
      <div className="min-h-dvh grid place-items-center text-ink-3">
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          Загружаем рабочее пространство…
        </div>
      </div>
    );
  }

  const isOutreachHome = session.role.base === 'outreach';
  const homePath = isOutreachHome ? '/work' : '/role-home';
  const unread = dashboard?.overdue.length ?? 0;

  const onSearchSubmit = () => {
    const q = search.trim();
    if (!q) return;
    navigate({ to: '/clients', search: { q } as never });
    setSearch('');
  };

  const pages = session.pages;

  return (
    <div className="flex min-h-dvh">
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-ink/30 animate-fade-in lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <aside
        className={`w-[15.75rem] shrink-0 h-dvh sticky top-0 flex flex-col gap-4 p-3 overflow-y-auto max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:bg-canvas max-lg:shadow-pop max-lg:transition-transform max-lg:duration-300 ${sidebarOpen ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full'}`}
        aria-label="Боковая панель"
      >
        <div className="flex items-center gap-2.5 rounded-xl bg-surface border border-line p-2 shadow-xs">
          <div className="grid place-items-center w-8 h-8 rounded-lg bg-ink text-surface text-[0.8125rem] font-semibold">Н</div>
          <div className="leading-tight min-w-0">
            <div className="font-semibold truncate">Фонд «Пример»</div>
            <div className="text-[0.75rem] text-ink-3">CRM, фаза P1</div>
          </div>
          <Button variant="icon-ghost" className="ml-auto w-7 h-7 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Закрыть меню">
            <X className="w-4 h-4" />
          </Button>
        </div>

        {pages.includes('clients') && (
          <form
            className="relative block"
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit();
            }}
          >
            <span className="sr-only">Найти клиента по УИК</span>
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3 pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              autoComplete="off"
              placeholder="Найти по УИК"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-8 rounded-lg border border-line bg-surface/60 pl-8 pr-14 placeholder:text-ink-3 transition hover:bg-surface focus:bg-surface focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-0.5 pointer-events-none">
              <kbd className="kbd">⌘</kbd>
              <kbd className="kbd">K</kbd>
            </span>
          </form>
        )}

        <div className="flex flex-col gap-4">
          <nav className="flex flex-col gap-0.5" aria-label="Разделы">
            <div className="px-2.5 pb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-ink-3">{session.role.name}</div>
            {pages.map((page) => {
              const Icon = PAGE_ICONS[page] ?? Table2;
              const active = activeSection === page;
              return (
                <Link key={page} to={`/${page}` as never} className="nav-item" aria-current={active ? 'page' : undefined}>
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{ROLE_LABELS[page] ?? page}</span>
                  {page === 'clients' && dashboard && <span className="ml-auto text-[0.75rem] text-ink-3 tabular-nums">{dashboard.metrics.clients}</span>}
                  {page === 'followups' && unread > 0 && (
                    <span className="ml-auto pill h-5 px-1.5 rounded-md bg-accent-soft text-accent-ink tabular-nums">{unread}</span>
                  )}
                </Link>
              );
            })}
          </nav>

          {pages.includes('clients') && (
            <div>
              <button className="flex w-full items-center gap-1 px-2.5 pb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-ink-3 hover:text-ink" onClick={() => setTreeOpen((v) => !v)} aria-expanded={treeOpen}>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${treeOpen ? '' : '-rotate-90'}`} />
                Мои проекты
              </button>
              {treeOpen && (
                <div className="ml-[1.0625rem] pl-2.5 border-l border-line flex flex-col gap-0.5 animate-fade-in">
                  {projects.map((p) => {
                    const on = activeSection === 'clients' && projectFilter === p.id;
                    return (
                      <button
                        key={p.id}
                        className={`nav-item ${on ? 'bg-surface text-ink font-medium shadow-xs ring-1 ring-line' : ''}`}
                        onClick={() => {
                          const next = on ? '' : p.id;
                          setProjectFilter(next);
                          navigate({ to: '/clients', search: (next ? { project: next } : {}) as never });
                        }}
                      >
                        <i className="w-2 h-2 rounded-[0.1875rem] shrink-0" style={{ background: p.color }} />
                        <span className="truncate">{p.short}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-auto flex flex-col gap-0.5">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button className="nav-item hidden">
                <HelpCircle className="w-4 h-4" />
                Горячие клавиши
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="menu" side="top" align="start">
                <div className="menu-label">Горячие клавиши</div>
                {[
                  ['Новый клиент', 'N'],
                  ['Поиск по УИК', '⌘ K'],
                  ['Закрыть окно или меню', 'Esc'],
                ].map(([label, key]) => (
                  <div key={key} className="flex items-center justify-between gap-6 h-8 px-2.5 text-ink-2">
                    {label}
                    <kbd className="kbd">{key}</kbd>
                  </div>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <button className="nav-item hidden" onClick={() => openModal('grants')}>
            <KeyRound className="w-4 h-4" />
            Мой доступ к полям
          </button>
        </div>

        <button className="flex items-center gap-2.5 rounded-xl bg-surface border border-line p-2 shadow-xs text-left transition hover:border-line-strong" onClick={() => openModal('profile')}>
          <span className="grid place-items-center w-8 h-8 rounded-full bg-accent-soft text-accent-ink text-[0.75rem] font-semibold">{initials(session.user.name)}</span>
          <span className="leading-tight min-w-0">
            <span className="block font-medium truncate">{session.user.name}</span>
            <span className="block text-[0.75rem] text-ink-3">{session.role.name}</span>
          </span>
          <ChevronsUpDown className="ml-auto w-4 h-4 text-ink-3" />
        </button>
      </aside>

      <div className="flex-1 min-w-0 p-2 lg:pl-0 max-sm:p-0">
        <div className="min-h-[calc(100dvh-1rem)] max-sm:min-h-dvh bg-surface rounded-2xl max-sm:rounded-none border border-line shadow-xs flex flex-col">
          <header className="flex items-center gap-2 px-4 lg:px-6 h-12 border-b border-line shrink-0">
            <Button variant="icon-ghost" className="lg:hidden -ml-2" onClick={() => setSidebarOpen(true)} aria-label="Открыть меню">
              <Menu className="w-4 h-4" />
            </Button>
            <Link to={homePath as never} className="app-current-date text-ink-3 text-[0.75rem] hover:text-ink truncate" data-date={todayIso}>
              {fmt(todayIso)}
            </Link>
            <div className="ml-auto flex items-center gap-2 shrink-0">
              <span className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-canvas text-ink-2 text-[0.75rem]">
                <Lock className="w-3.5 h-3.5" />
                Просмотр чувствительных полей пишется в журнал
              </span>
              <Popover.Root>
                <Popover.Trigger asChild>
                  <Button variant="icon" className="relative" aria-label="Уведомления">
                    <Bell className="w-4 h-4" />
                    {unread > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent ring-2 ring-surface" />}
                  </Button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content className="menu w-[18.75rem]" align="end">
                    <div className="menu-label">Уведомления</div>
                    {unread === 0 ? (
                      <p className="px-2.5 py-2 text-ink-3">Просроченных контактов нет.</p>
                    ) : (
                      dashboard?.overdue.slice(0, 3).map((c) => (
                        <Link key={c.id} to={`/clients/${c.id}/followups` as never} className="menu-item h-auto py-2 items-start">
                          <AlertTriangle className="w-4 h-4 mt-0.5 text-bad" />
                          <span className="leading-tight">
                            <span className="block text-ink">
                              Просрочен контакт: <span className="font-mono">{c.uik}</span>
                            </span>
                            <span className="block text-[0.75rem] text-ink-3">План был {fmt(c.planned)}</span>
                          </span>
                        </Link>
                      ))
                    )}
                    <div className="menu-sep" />
                    <div className="menu-item h-auto py-2 items-start cursor-default hover:bg-transparent">
                      <KeyRound className="w-4 h-4 mt-0.5 text-ink-3" />
                      <span className="leading-tight">
                        <span className="block text-ink">Права на поля настраивает суперадминистратор</span>
                        <span className="block text-[0.75rem] text-ink-3">Изменения применяются при входе в профиль</span>
                      </span>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
              <label className="sr-only" htmlFor="demoRole">
                Демо-роль
              </label>
              <Select
                id="demoRole"
                className="h-8 w-[11.875rem] max-sm:w-[8rem]"
                title="Переключить роль в прототипе"
                value={session.user.role}
                onChange={async (e) => {
                  await switchRole(e.target.value);
                  qc.clear();
                  navigate({ to: (e.target.value === 'outreach' ? '/work' : '/role-home') as never });
                }}
              >
                {session.users
                  .filter((u, idx, arr) => arr.findIndex((x) => x.role === u.role) === idx)
                  .map((u) => (
                    <option key={u.role} value={u.role}>
                      {u.role === session.user.role ? session.role.name : u.role === 'outreach' ? 'Аутрич-сотрудник' : u.role === 'coord' ? 'Координатор' : u.role === 'pm' ? 'Руководитель проекта' : u.role === 'psych' ? 'Психолог' : u.role === 'warehouse' ? 'Склад' : u.role === 'director' ? 'Директор' : u.role === 'admin' ? 'Суперадминистратор' : 'Фандрайзер'}
                    </option>
                  ))}
              </Select>
            </div>
          </header>
          <main className="flex-1 min-w-0">{children}</main>
        </div>
      </div>

      {selectedClients.size > 0 && activeSection === 'clients' && (
        <div className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1.5 shadow-pop animate-rise" role="toolbar" aria-label="Действия с выбранными">
            <span className="px-2.5 font-medium tabular-nums">Выбрано: {selectedClients.size}</span>
            <span className="w-px h-5 bg-line" />
            <Button variant="ghost" onClick={() => openModal('event')}>
              <Calendar className="w-4 h-4" />
              Записать на мероприятие
            </Button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="ghost">
                  <FolderPlus className="w-4 h-4" />
                  Добавить в проект
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className="menu" side="top">
                  {projects.map((p) => (
                    <DropdownMenu.Item
                      key={p.id}
                      className="menu-item"
                      onSelect={async () => {
                        if (p.id === 'support') {
                          if (selectedClients.size !== 1) {
                            toast({ title: 'Выберите одного клиента для согласия на сопровождение', tone: 'info' });
                            return;
                          }
                          openModal('supportDecision', { cid: [...selectedClients][0] });
                          return;
                        }
                        try {
                          await api.bulkProject([...selectedClients], p.id);
                          qc.invalidateQueries();
                          clearSelectedClients();
                          toast({ title: 'Клиенты добавлены в проект' });
                        } catch (err) {
                          toast({ title: 'Не удалось добавить', sub: (err as Error).message, tone: 'bad' });
                        }
                      }}
                    >
                      {p.name}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <Button variant="icon-ghost" onClick={clearSelectedClients} aria-label="Снять выделение">
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuickActions({ cid }: { cid?: string }) {
  const openModal = useUi((s) => s.openModal);
  const can = useSession((s) => s.can);
  const session = useSession((s) => s.session);
  if (!session?.ops.includes('outreach')) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {!cid && (
        <Button variant="dark" onClick={() => openModal('client')}>
          <Plus className="w-4 h-4" />
          Новый клиент
        </Button>
      )}
      <Button onClick={() => openModal('test', { cid })} disabled={!can('hiv_test', 'result', 'write') || !can('hiv_test', 'comment', 'write')}>
        <FlaskConical className="w-4 h-4" />
        Внести тест
      </Button>
      <Button onClick={() => openModal('event', { cid })}>
        <Plus className="w-4 h-4" />
        Новая запись
      </Button>
      {cid && can('follow_up', 'result', 'write') && (
        <Button onClick={() => openModal('followup', { cid })}>
          <Activity className="w-4 h-4" />
          Отметить контакт
        </Button>
      )}
      {cid && (
        <Button variant="ghost" onClick={() => openModal('correction', { cid })}>
          <Pencil className="w-4 h-4" />
          Исправление через руководителя
        </Button>
      )}
    </div>
  );
}

export function Breadcrumbs({ clientId, uik }: { clientId: string; uik: string }) {
  return (
    <div className="flex items-center gap-2 min-h-16 px-6 max-sm:px-4 border-b border-line">
      <Link to="/clients" className="btn btn-icon btn-ghost -ml-2" aria-label="Назад к списку">
        ←
      </Link>
      <nav className="flex items-center gap-1.5 min-w-0" aria-label="Путь">
        <Link to="/clients" className="text-ink-3 hover:text-ink">
          Клиенты
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-ink-3" />
        <span className="font-mono font-medium" aria-current="page">
          {uik}
        </span>
      </nav>
      <span className="ml-auto text-ink-3 text-[0.75rem] font-mono">{clientId.slice(0, 8)}</span>
    </div>
  );
}

export function ArrowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to as never} className="inline-flex items-center gap-1 font-medium hover:text-accent-ink">
      {children}
      <ArrowRight className="w-3.5 h-3.5" />
    </Link>
  );
}
