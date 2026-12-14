import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRouter } from '@/router';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';

function renderApp(initialPath = '/work') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialPath] }));
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('CRM UI', () => {
  beforeEach(async () => {
    useUi.setState({ modal: null, selectedClients: new Set(), revealedTests: new Map(), toasts: [] });
    useSession.setState({ session: null, loading: true });
  });

  it('renders the outreach dashboard with computed metrics and quick actions', async () => {
    renderApp('/work');
    expect(await screen.findByRole('heading', { name: 'Моя работа' })).toBeInTheDocument();
    expect(await screen.findByText('Просроченные контакты')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Новый клиент/ })).toBeInTheDocument();
  });

  it('renders the client registry and opens the new client modal', async () => {
    const user = userEvent.setup();
    renderApp('/clients');
    expect(await screen.findByRole('heading', { name: /Клиенты/ })).toBeInTheDocument();
    const searchInput = await screen.findByPlaceholderText('Поиск по УИК');
    await user.type(searchInput, 'УИК-0001');
    await waitFor(() => expect(screen.getByText('УИК-0001')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /Новый клиент/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('УИК')).toBeInTheDocument();
    expect(within(dialog).getByText('Проекты')).toBeInTheDocument();
  });

  it('opens client card and reveals hidden test result on demand', async () => {
    const user = userEvent.setup();
    renderApp('/clients/c1/tests');
    expect(await screen.findByRole('heading', { name: 'УИК-0001' })).toBeInTheDocument();
    const showButtons = await screen.findAllByRole('button', { name: /Показать/ });
    expect(screen.getAllByText('••••••').length).toBeGreaterThan(0);

    await user.click(showButtons[0]!);
    await waitFor(() => expect(screen.getByText('Просмотр записан в журнал')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Скрыть/ })).toBeInTheDocument();
  });
});
