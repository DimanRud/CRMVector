import { create } from 'zustand';

export type ModalKind =
  | 'client'
  | 'event'
  | 'test'
  | 'followup'
  | 'grants'
  | 'profile'
  | 'supportDecision'
  | 'milestone'
  | 'caseReview'
  | 'correction'
  | 'reviewCorrection'
  | 'task'
  | 'taskComment'
  | 'kit'
  | 'skill'
  | 'assign-task'
  | 'edit-task'
  | 'trip'
  | 'trip-report'
  | 'trip-review'
  | 'appointment'
  | 'consultation'
  | 'supply'
  | 'assemble'
  | 'good'
  | 'rate'
  | 'labor'
  | 'contact'
  | 'project'
  | 'user'
  | 'role'
  | 'asset'
  | 'token'
  | 'lead'
  | 'donation'
  | 'campaign'
  | 'campaign-preview'
  | 'kit-template'
  | 'export';

export interface ModalContext {
  id?: string;
  cid?: string;
  testId?: string;
  appointment?: string;
  entity?: 'client' | 'test' | 'followup' | 'event';
  targetId?: string;
  format?: 'json' | 'csv' | 'xml';
}

interface ToastItem {
  id: string;
  title: string;
  sub?: string;
  tone?: 'ok' | 'bad' | 'info';
  action?: { label: string; href: string };
}

interface UiState {
  modal: { kind: ModalKind; ctx: ModalContext } | null;
  sidebarOpen: boolean;
  selectedClients: Set<string>;
  revealedTests: Map<string, string>;
  toasts: ToastItem[];
  openModal: (kind: ModalKind, ctx?: ModalContext) => void;
  closeModal: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleClient: (id: string) => void;
  setSelectedClients: (ids: string[]) => void;
  clearSelectedClients: () => void;
  revealTest: (id: string, result: string) => void;
  hideTest: (id: string) => void;
  toast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

let toastSeq = 0;

export const useUi = create<UiState>((set) => ({
  modal: null,
  sidebarOpen: false,
  selectedClients: new Set(),
  revealedTests: new Map(),
  toasts: [],
  openModal: (kind, ctx = {}) => set({ modal: { kind, ctx } }),
  closeModal: () => set({ modal: null }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleClient: (id) =>
    set((s) => {
      const next = new Set(s.selectedClients);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { selectedClients: next };
    }),
  setSelectedClients: (ids) => set({ selectedClients: new Set(ids) }),
  clearSelectedClients: () => set({ selectedClients: new Set() }),
  revealTest: (id, result) =>
    set((s) => {
      const next = new Map(s.revealedTests);
      next.set(id, result);
      return { revealedTests: next };
    }),
  hideTest: (id) =>
    set((s) => {
      const next = new Map(s.revealedTests);
      next.delete(id);
      return { revealedTests: next };
    }),
  toast: (toast) => {
    const id = `toast-${++toastSeq}`;
    set((s) => ({ toasts: [{ ...toast, id }, ...s.toasts].slice(0, 5) }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 5000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
