import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  Outlet,
  type RouterHistory,
} from '@tanstack/react-router';
import { getAuthToken } from '@/lib/api';
import { ENABLED_ROLES, isRole, roleHome } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { AppShell } from '@/components/layout';
import { CoreModals } from '@/components/modals-core';
import { WorkModals } from '@/components/modals-work';
import { Toasts } from '@/components/toasts';
import { LoginPage } from '@/pages/login';
import { ClientsPage } from '@/pages/clients';
import { ClientDetailPage } from '@/pages/client-detail';
import { CorrectionsPage, KitsPage, SkillsPage, TasksPage, WorklogPage } from '@/pages/outreach-tools';
import { EventsPage, FollowupsPage, InstitutionsPage, TestsPage } from '@/pages/records';
import { WorkPage } from '@/pages/work';
import { ROLE_SECTION_PAGES } from '@/pages/roles';
import { AdminHomePage } from '@/pages/roles/admin';
import { CoordHomePage } from '@/pages/roles/coord';
import { DirectorHomePage } from '@/pages/roles/director';
import { FundHomePage } from '@/pages/roles/fund';
import { PmHomePage } from '@/pages/roles/pm';
import { PsychHomePage } from '@/pages/roles/psych';
import { WarehouseHomePage } from '@/pages/roles/warehouse';
import type { RoleBase } from '@/types/domain';

async function resolveSession() {
  const store = useSession.getState();
  if (!store.session && getAuthToken()) {
    await store.load();
  }
  return useSession.getState().session;
}

async function requireRoleAccess(roleParam: string) {
  const session = await resolveSession();
  if (!session) {
    throw redirect({ to: '/' });
  }
  if (!isRole(roleParam) || roleParam !== session.role.base || !ENABLED_ROLES.includes(roleParam)) {
    throw redirect({ to: roleHome(session.role.base) });
  }
  return { session, role: session.role.base };
}

function ProtectedLayout() {
  return (
    <AppShell>
      <Outlet />
      <CoreModals />
      <WorkModals />
      <Toasts />
    </AppShell>
  );
}

function RoleHome() {
  const role = useSession((s) => s.session?.role.base);
  switch (role) {
    case 'outreach':
      return <WorkPage />;
    case 'admin':
      return <AdminHomePage />;
    case 'coord':
      return <CoordHomePage />;
    case 'pm':
      return <PmHomePage />;
    case 'psych':
      return <PsychHomePage />;
    case 'warehouse':
      return <WarehouseHomePage />;
    case 'director':
      return <DirectorHomePage />;
    case 'fund':
      return <FundHomePage />;
    default:
      return null;
  }
}

const rootRoute = createRootRoute({ component: Outlet });

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: async () => {
    const session = await resolveSession();
    if (session) throw redirect({ to: roleHome(session.role.base) });
  },
  component: LoginPage,
});

const roleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$role',
  beforeLoad: ({ params }) => requireRoleAccess(params.role),
  component: ProtectedLayout,
});

const roleHomeRoute = createRoute({
  getParentRoute: () => roleRoute,
  path: '/',
  component: RoleHome,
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

const roleClientsRoute = createRoute({
  getParentRoute: () => roleRoute,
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
  beforeLoad: ({ context }) => {
    if (!context.session.pages.includes('clients')) throw redirect({ to: roleHome(context.role) });
  },
  component: ClientsPage,
});

const roleClientDetailRoute = createRoute({
  getParentRoute: () => roleRoute,
  path: '/clients/$clientId',
  beforeLoad: ({ context }) => {
    if (!context.session.pages.includes('clients')) throw redirect({ to: roleHome(context.role) });
  },
  component: ClientDetailPage,
});

const roleClientTabRoute = createRoute({
  getParentRoute: () => roleRoute,
  path: '/clients/$clientId/$tab',
  beforeLoad: ({ context }) => {
    if (!context.session.pages.includes('clients')) throw redirect({ to: roleHome(context.role) });
  },
  component: ClientDetailPage,
});

function RoleSection() {
  const { role } = roleRoute.useRouteContext();
  const { section } = roleSectionRoute.useParams();
  const pages = useSession((s) => s.session?.pages ?? []);
  if (section === 'role-home') {
    return <RoleHome />;
  }
  if (!pages.includes(section)) {
    return <RoleHome />;
  }
  switch (section) {
    case 'work':
      return <WorkPage />;
    case 'events':
      return <EventsPage />;
    case 'tests':
      return <TestsPage />;
    case 'followups':
      return <FollowupsPage />;
    case 'institutions':
      return <InstitutionsPage />;
    case 'tasks':
      return <TasksPage />;
    case 'kits':
      return <KitsPage />;
    case 'worklog':
      return <WorklogPage />;
    case 'skills':
      return <SkillsPage />;
    case 'corrections':
    case 'reviews':
      return <CorrectionsPage />;
    default: {
      const Page = ROLE_SECTION_PAGES[role as RoleBase];
      return <Page section={section} />;
    }
  }
}

const roleSectionRoute = createRoute({
  getParentRoute: () => roleRoute,
  path: '/$section',
  beforeLoad: ({ context, params }) => {
    if (params.section === 'role-home') {
      throw redirect({ to: roleHome(context.role) });
    }
    if (!context.session.pages.includes(params.section)) {
      throw redirect({ to: roleHome(context.role) });
    }
  },
  component: RoleSection,
});

const catchAllRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '*',
  beforeLoad: async () => {
    const session = await resolveSession();
    throw redirect({ to: session ? roleHome(session.role.base) : '/' });
  },
});

export const routeTree = rootRoute.addChildren([
  loginRoute,
  roleRoute.addChildren([roleHomeRoute, roleClientsRoute, roleClientDetailRoute, roleClientTabRoute, roleSectionRoute]),
  catchAllRoute,
]);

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
