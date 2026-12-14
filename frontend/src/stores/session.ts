import { create } from 'zustand';
import type { GrantForm, SessionInfo } from '@/types/domain';
import { api } from '@/lib/api';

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
      const session = await api.session();
      set({ session, loading: false });
    } catch (e) {
      set({ loading: false });
      throw e;
    }
  },
  switchRole: async (roleId) => {
    const session = await api.switchRole(roleId);
    set({ session });
  },
  switchUser: async (userId) => {
    const session = await api.switchUser(userId);
    set({ session });
  },
  can: (form, key, level = 'read') => {
    const grant = get().session?.grants?.[form]?.[key];
    return level === 'read' ? grant === 'read' || grant === 'write' : grant === 'write';
  },
}));
