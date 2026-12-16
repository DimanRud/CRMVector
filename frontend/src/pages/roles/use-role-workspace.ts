import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { DEMO_TODAY } from '@/lib/utils';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import type {
  Appointment,
  Asset,
  AuditEntry,
  Campaign,
  Consultation,
  Donation,
  ErrorLogEntry,
  GrantForm,
  GrantLevel,
  InstitutionContact,
  Lead,
  StockMove,
  Trip,
} from '@/types/domain';

export function useRoleWorkspace() {
  const session = useSession((s) => s.session);
  const openModal = useUi((s) => s.openModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const [project, setProject] = useState('');
  const [month, setMonth] = useState(DEMO_TODAY.slice(0, 7));
  const [leadType, setLeadType] = useState('all');
  const [grantsRole, setGrantsRole] = useState('outreach');

  const base = session?.role.base;
  const inScope = <T extends { project?: string }>(rows: T[]) => rows.filter((r) => !project || r.project === project);

  const { data: summary = [] } = useQuery({ queryKey: ['project-summary'], queryFn: api.projectSummary, enabled: ['coord', 'pm', 'director', 'admin', 'fund'].includes(base ?? '') });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks });
  const { data: trips = [] } = useQuery({ queryKey: ['role-records', 'trips'], queryFn: () => api.roleRecords<Trip>('trips'), enabled: ['coord', 'pm', 'director', 'admin', 'outreach'].includes(base ?? '') });
  const { data: appointments = [] } = useQuery({ queryKey: ['role-records', 'appointments'], queryFn: () => api.roleRecords<Appointment>('appointments'), enabled: ['coord', 'pm', 'psych', 'outreach', 'admin'].includes(base ?? '') });
  const { data: consultations = [] } = useQuery({ queryKey: ['role-records', 'consultations'], queryFn: () => api.roleRecords<Consultation>('consultations'), enabled: base === 'psych' });
  const { data: receipts = [] } = useQuery({ queryKey: ['role-records', 'receipts'], queryFn: () => api.roleRecords<StockMove>('receipts'), enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: goodsMoves = [] } = useQuery({ queryKey: ['role-records', 'goodsMoves'], queryFn: () => api.roleRecords<StockMove>('goodsMoves'), enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: assemblies = [] } = useQuery({ queryKey: ['role-records', 'assemblies'], queryFn: () => api.roleRecords<{ id: string; kit: string; quantity: number; date: string }>('assemblies'), enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: contacts = [] } = useQuery({ queryKey: ['role-records', 'contacts'], queryFn: () => api.roleRecords<InstitutionContact>('contacts'), enabled: ['coord', 'pm', 'admin'].includes(base ?? '') });
  const { data: assets = [] } = useQuery({ queryKey: ['role-records', 'assets'], queryFn: () => api.roleRecords<Asset>('assets'), enabled: base === 'admin' });
  const { data: tokens = [] } = useQuery({ queryKey: ['role-records', 'tokens'], queryFn: () => api.roleRecords<import('@/types/domain').ApiToken>('tokens'), enabled: base === 'admin' });
  const { data: audit = [] } = useQuery({ queryKey: ['role-records', 'audit'], queryFn: () => api.roleRecords<AuditEntry>('audit'), enabled: base === 'admin' });
  const { data: errors = [] } = useQuery({ queryKey: ['role-records', 'errors'], queryFn: () => api.roleRecords<ErrorLogEntry>('errors'), enabled: base === 'admin' });
  const { data: leads = [] } = useQuery({ queryKey: ['role-records', 'leads'], queryFn: () => api.roleRecords<Lead>('leads'), enabled: base === 'fund' });
  const { data: donations = [] } = useQuery({ queryKey: ['role-records', 'donations'], queryFn: () => api.roleRecords<Donation>('donations'), enabled: base === 'fund' });
  const { data: campaigns = [] } = useQuery({ queryKey: ['role-records', 'campaigns'], queryFn: () => api.roleRecords<Campaign>('campaigns'), enabled: base === 'fund' });
  const { data: fundSummary } = useQuery({ queryKey: ['fund-summary'], queryFn: api.fundSummary, enabled: base === 'fund' });
  const { data: inventory } = useQuery({ queryKey: ['inventory'], queryFn: api.inventory, enabled: ['warehouse', 'admin'].includes(base ?? '') });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team, enabled: ['coord', 'pm', 'director', 'admin'].includes(base ?? '') });
  const { data: rates = [] } = useQuery({ queryKey: ['rates'], queryFn: api.rates, enabled: ['coord', 'director', 'admin'].includes(base ?? '') });
  const { data: workRows = [] } = useQuery({ queryKey: ['worklog', 'all'], queryFn: () => api.worklog(undefined, true), enabled: ['coord', 'director', 'admin', 'warehouse'].includes(base ?? '') });
  const { data: adminRoles = [] } = useQuery({ queryKey: ['admin-roles'], queryFn: api.adminRoles, enabled: ['coord', 'pm', 'director', 'admin'].includes(base ?? '') });
  const { data: roleGrants = {} } = useQuery({ queryKey: ['role-grants', grantsRole], queryFn: () => api.roleGrants(grantsRole), enabled: base === 'admin' });
  const { data: cases = [] } = useQuery({ queryKey: ['cases'], queryFn: api.cases, enabled: ['coord', 'pm', 'admin'].includes(base ?? '') });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }), enabled: ['coord', 'pm', 'psych', 'admin', 'outreach'].includes(base ?? '') });

  const cancelSupply = useMutation({
    mutationFn: ({ kind, id }: { kind: 'kit' | 'good'; id: string }) => api.cancelSupply(kind, id),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Поставка отменена' }); },
    onError: (e) => toast({ title: 'Нельзя отменить', sub: (e as Error).message, tone: 'bad' }),
  });

  const revokeToken = useMutation({
    mutationFn: (id: string) => api.revokeToken(id),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Токен отозван' }); },
  });

  const updateGrant = useMutation({
    mutationFn: ({ roleId, form, key, level }: { roleId: string; form: GrantForm; key: string; level: GrantLevel }) => api.setFieldGrant(roleId, form, key, level),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Права на поле обновлены' }); },
    onError: (e) => toast({ title: 'Ошибка', sub: (e as Error).message, tone: 'bad' }),
  });

  const updateCapability = useMutation({
    mutationFn: ({ roleId, permission, enabled }: { roleId: string; permission: string; enabled: boolean }) => api.setRoleCapability(roleId, permission, enabled),
    onSuccess: () => { qc.invalidateQueries(); toast({ title: 'Полномочия обновлены' }); },
    onError: (e) => toast({ title: 'Ошибка', sub: (e as Error).message, tone: 'bad' }),
  });

  const filterProps = { project, onProjectChange: setProject };
  const monthRows = inScope(workRows).filter((r) => !month || r.date.startsWith(month));

  return {
    session,
    base,
    openModal,
    inScope,
    filterProps,
    project,
    month,
    setMonth,
    monthRows,
    leadType,
    setLeadType,
    grantsRole,
    setGrantsRole,
    summary,
    projects,
    tasks,
    trips,
    appointments,
    consultations,
    receipts,
    goodsMoves,
    assemblies,
    contacts,
    assets,
    tokens,
    audit,
    errors,
    leads,
    donations,
    campaigns,
    fundSummary,
    inventory,
    team,
    rates,
    workRows,
    adminRoles,
    roleGrants,
    cases,
    clientsPage,
    cancelSupply,
    revokeToken,
    updateGrant,
    updateCapability,
  };
}

export type RoleWorkspace = ReturnType<typeof useRoleWorkspace>;
