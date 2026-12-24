import { create } from 'zustand';
import type { GrantForm, SessionInfo } from '@/types/domain';
import { api, isMock, getDemoToken } from '@/lib/api';

// Демо-пользователи Keycloak (пароль единый, см. keycloak/realm-crm-nko.json)
const DEMO_PASSWORD = 'demo-password-123';

interface SessionState {
  session: SessionInfo | null;
  loading: boolean;
  load: () => Promise<void>;
  switchRole: (roleId: string) => Promise<void>;
  switchUser: (userId: string) => Promise<void>;
  can: (form: GrantForm, key: string, level?: 'read' | 'write') => boolean;
}

export const useSession = create<SessionState>((set, get) => ({
  session: null,
  loading: true,
  load: async () => {
    set({ loading: true });
    try {
      // Живой бэкенд без токена: автоматический демо-вход аутрич-сотрудника,
      // дальше роли переключаются штатным переключателем
      if (!isMock && !getDemoToken()) {
        await api.demoLogin('demo.outreach', DEMO_PASSWORD);
      }
      const session = await api.session();
      set({ session, loading: false });
    } catch (e) {
      set({ loading: false });
      throw e;
    }
  },
  switchRole: async (roleId) => {
    if (!isMock) {
      await api.demoLogin(`demo.${roleId}`, DEMO_PASSWORD);
      set({ session: await api.session() });
      return;
    }
    const session = await api.switchRole(roleId);
    set({ session });
  },
  switchUser: async (userId) => {
    if (!isMock) {
      await api.demoLogin(userId, DEMO_PASSWORD);
      set({ session: await api.session() });
      return;
    }
    const session = await api.switchUser(userId);
    set({ session });
  },
  can: (form, key, level = 'read') => {
    const grant = get().session?.grants?.[form]?.[key];
    return level === 'read' ? grant === 'read' || grant === 'write' : grant === 'write';
  },
}));
