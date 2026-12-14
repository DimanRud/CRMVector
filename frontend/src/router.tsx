import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  type RouterHistory,
} from '@tanstack/react-router';
import { AppShell } from '@/components/layout';
import { CoreModals } from '@/components/modals-core';
import { WorkModals } from '@/components/modals-work';
import { Toasts } from '@/components/toasts';
import { ClientsPage } from '@/pages/clients';
import { ClientDetailPage } from '@/pages/client-detail';
import { CorrectionsPage, KitsPage, SkillsPage, TasksPage, WorklogPage } from '@/pages/outreach-tools';
import { EventsPage, FollowupsPage, InstitutionsPage, TestsPage } from '@/pages/records';
import { RoleDispatcher } from '@/pages/role-pages';
import { WorkPage } from '@/pages/work';

function RootLayout() {
  return (
    <AppShell>
      <Outlet />
      <CoreModals />
      <WorkModals />
      <Toasts />
    </AppShell>
  );
}

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => <Navigate to="/work" />,
});

export interface ClientsSearch {
  q?: string;
  project?: string;
  inst?: string;
  status?: string;
  sort?: 'last' | 'uik' | 'age' | 'inst';
  dir?: 'asc' | 'desc';
  page?: number;
  per?: number;
  view?: 'table' | 'cards';
  stats?: 'on' | 'off';
}

const clientsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/clients',
  validateSearch: (search: Record<string, unknown>): ClientsSearch => ({
    q: typeof search.q === 'string' ? search.q : '',
    project: typeof search.project === 'string' ? search.project : '',
    inst: typeof search.inst === 'string' ? search.inst : '',
    status: typeof search.status === 'string' ? search.status : '',
    sort: (typeof search.sort === 'string' ? search.sort : 'last') as ClientsSearch['sort'],
    dir: (typeof search.dir === 'string' ? search.dir : 'desc') as ClientsSearch['dir'],
    page: Number(search.page) || 1,
    per: Number(search.per) || 10,
    view: search.view === 'cards' ? 'cards' : 'table',
    stats: search.stats === 'off' ? 'off' : 'on',
  }),
  component: ClientsPage,
});

const clientDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/clients/$clientId',
  component: ClientDetailPage,
});

const clientTabRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/clients/$clientId/$tab',
  component: ClientDetailPage,
});

const outreachPages = {
  work: WorkPage,
  events: EventsPage,
  tests: TestsPage,
  followups: FollowupsPage,
  institutions: InstitutionsPage,
  tasks: TasksPage,
  kits: KitsPage,
  worklog: WorklogPage,
  skills: SkillsPage,
  corrections: CorrectionsPage,
} as const;

const roleSections = [
  'role-home',
  'projects',
  'team-tasks',
  'trips',
  'my-trips',
  'schedule',
  'team',
  'contacts',
  'labor',
  'reports',
  'reviews',
  'case-reviews',
  'consultations',
  'psych-dynamics',
  'inventory',
  'supplies',
  'assembly',
  'kit-catalog',
  'issues',
  'payroll',
  'acts',
  'rates',
  'role-settings',
  'assets',
  'tokens',
  'audit',
  'error-log',
  'leads',
  'donations',
  'campaigns',
  'fund-reports',
] as const;

const outreachRoutes = Object.entries(outreachPages).map(([path, component]) =>
  createRoute({ getParentRoute: () => rootRoute, path: `/${path}`, component }),
);

const roleRoutes = roleSections.map((section) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path: `/${section}`,
    component: section === 'reviews' ? CorrectionsPage : () => <RoleDispatcher section={section} />,
  }),
);

export const routeTree = rootRoute.addChildren([indexRoute, clientsRoute, clientDetailRoute, clientTabRoute, ...outreachRoutes, ...roleRoutes]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    history: history ?? createHashHistory(),
    defaultPreload: 'intent',
  });
}

export const router = createAppRouter();

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
