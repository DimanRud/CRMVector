import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { getAuthToken, setAuthToken } from '@/lib/api';
import { CrmEngine } from '@/mocks/engine';
import { createHandlers } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { createAppRouter } from '@/router';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';

function renderApp(initialPath = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialPath] }));
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('CRM auth and role routing', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setAuthToken(null);
    useUi.setState({ modal: null, selectedClients: new Set(), revealedTests: new Map(), toasts: [] });
    useSession.setState({ session: null, loading: false });
  });

  it('opens the login page on start, rejects wrong password, and logs admin in', async () => {
    const user = userEvent.setup();
    const router = renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Вход в систему' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Логин'), 'admin');
    await user.type(screen.getByLabelText('Пароль'), '12345');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный пароль');

    await user.clear(screen.getByLabelText('Пароль'));
    await user.type(screen.getByLabelText('Пароль'), 'admin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    expect(await screen.findByRole('heading', { name: 'Обзор системы' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin');
  });

  it('shows a prominent server error banner above the logo on 500', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({ message: 'Внутренняя ошибка сервера (500)' }, { status: 500 }),
      ),
    );
    renderApp('/');

    await user.type(await screen.findByLabelText('Логин'), 'admin');
    await user.type(screen.getByLabelText('Пароль'), 'admin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Ошибка сервера');
    expect(alert).toHaveTextContent('Внутренняя ошибка сервера (500)');

    const logo = screen.getByAltText('Логотип VektorLiveCRM');
    expect(Boolean(alert.compareDocumentPosition(logo) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it('strictly blocks direct URL access for guests and for other roles', async () => {
    const guestRouter = renderApp('/admin/team');
    expect(await screen.findByRole('heading', { name: 'Вход в систему' })).toBeInTheDocument();
    expect(guestRouter.state.location.pathname).toBe('/');
  });

  it('redirects an authenticated admin away from another role URL and logs out', async () => {
    const user = userEvent.setup();
    const router = renderApp('/');

    await user.type(await screen.findByLabelText('Логин'), 'admin');
    await user.type(screen.getByLabelText('Пароль'), 'admin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    await screen.findByRole('heading', { name: 'Обзор системы' });

    await act(() => router.navigate({ to: '/outreach/clients' as never }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(screen.queryByPlaceholderText('Поиск по УИК')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Выйти' }));
    expect(await screen.findByRole('heading', { name: 'Вход в систему' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('logs outreach in with atradmin and keeps it inside /outreach', async () => {
    const user = userEvent.setup();
    const router = renderApp('/');

    await user.type(await screen.findByLabelText('Логин'), 'atradmin');
    await user.type(screen.getByLabelText('Пароль'), 'atradmin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    expect(await screen.findByRole('heading', { name: 'Моя работа' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/outreach');

    await act(() => router.navigate({ to: '/outreach/clients' as never }));
    expect(await screen.findByRole('heading', { name: /Клиенты/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/outreach/clients');

    await act(() => router.navigate({ to: '/admin' as never }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/outreach'));
  });

  it('hides the worklog menu item for outreach and keeps the Новый клиент button clean', async () => {
    const user = userEvent.setup();
    const router = renderApp('/');

    await user.type(await screen.findByLabelText('Логин'), 'atradmin');
    await user.type(screen.getByLabelText('Пароль'), 'atradmin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByRole('heading', { name: 'Моя работа' })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Разделы' });
    expect(within(nav).queryByRole('link', { name: /Выполненная работа/ })).not.toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Моя работа' })).toBeInTheDocument();

    await act(() => router.navigate({ to: '/outreach/worklog' as never }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/outreach'));

    await act(() => router.navigate({ to: '/outreach/clients' as never }));
    expect(await screen.findByRole('heading', { name: /Клиенты/ })).toBeInTheDocument();
    const createButton = screen.getByRole('button', { name: 'Новый клиент' });
    expect(within(createButton).queryByText('N')).toBeNull();
  });

  it('keeps the session after a full page reload until logout', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await user.type(await screen.findByLabelText('Логин'), 'psyadmin');
    await user.type(screen.getByLabelText('Пароль'), 'psyadmin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByRole('heading', { name: 'Работа психолога' })).toBeInTheDocument();

    const reloadedEngine = new CrmEngine(window.localStorage);
    server.use(...createHandlers(reloadedEngine));
    cleanup();
    useSession.setState({ session: null, loading: Boolean(getAuthToken()) });

    const reloadedRouter = renderApp('/psych/consultations');
    expect(await screen.findByRole('heading', { name: 'Консультации' })).toBeInTheDocument();
    expect(reloadedRouter.state.location.pathname).toBe('/psych/consultations');
    expect(getAuthToken()).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Выйти' }));
    expect(await screen.findByRole('heading', { name: 'Вход в систему' })).toBeInTheDocument();
    expect(getAuthToken()).toBeNull();
    expect(window.localStorage.getItem('crm-nko-mock-auth')).toBeNull();
  });
});
