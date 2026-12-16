import { create } from 'zustand';
import type { GrantForm, SessionInfo } from '@/types/domain';
import { api, ApiError, getAuthToken, setAuthToken } from '@/lib/api';

interface SessionState {
  session: SessionInfo | null;
  loading: boolean;
  load: () => Promise<void>;
  login: (login: string, password: string) => Promise<SessionInfo>;
  logout: () => Promise<void>;
  can: (form: GrantForm, key: string, level?: 'read' | 'write') => boolean;
}

export const useSession = create<SessionState>((set, get) => ({
  session: null,
  loading: Boolean(getAuthToken()),
  load: async () => {
    if (!getAuthToken()) {
      set({ session: null, loading: false });
      return;
    }
    if (get().session) {
      set({ loading: false });
      return;
    }
    set({ loading: true });
    try {
      const session = await api.session();
      set({ session, loading: false });
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setAuthToken(null);
        set({ session: null, loading: false });
      } else {
        set({ loading: false });
      }
    }
  },
  login: async (login, password) => {
    const { token } = await api.login({ login, password });
    setAuthToken(token);
    try {
      const session = await api.session();
      set({ session, loading: false });
      return session;
    } catch (e) {
      setAuthToken(null);
      throw e;
    }
  },
  logout: async () => {
    try {
      if (getAuthToken()) await api.logout();
    } finally {
      setAuthToken(null);
      set({ session: null, loading: false });
    }
  },
  can: (form, key, level = 'read') => {
    const grant = get().session?.grants?.[form]?.[key];
    return level === 'read' ? grant === 'read' || grant === 'write' : grant === 'write';
  },
}));
