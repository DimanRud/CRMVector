import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmt, money } from '@/lib/utils';
import { useCurrentDate } from '@/lib/use-current-date';
import { EmptyState, PageHead, Select, WrapTable } from '@/components/ui';
import type { ProjectSummary, WorkRecord } from '@/types/domain';
import { FIELD_DEFINITIONS } from '@/mocks/seed';

export const correctionFieldLabel = (key: string) =>
  ({ uik: 'УИК', date: 'Дата', result: 'Результат', comment: 'Комментарий', topic: 'Тема' })[key] ??
  FIELD_DEFINITIONS.find((f) => f.key === key)?.label ??
  key;

export function RoleTable({ headers, rows, empty = 'Записей пока нет' }: { headers: ReactNode[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) {
    return (
      <div className="section">
        <EmptyState title={empty} text="Создайте запись или измените выбранный проект." />
      </div>
    );
  }
  return (
    <WrapTable>
      <thead>
        <tr>{headers.map((h, i) => <th key={i} className="th">{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((cells, i) => (
          <tr key={i} className="hover:bg-sunken">
            {cells.map((c, j) => <td key={j} className="td align-top">{c ?? '—'}</td>)}
          </tr>
        ))}
      </tbody>
    </WrapTable>
  );
}

export function RolePage({
  title,
  actions,
  children,
  project,
  onProjectChange,
  filter = true,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  project?: string;
  onProjectChange?: (v: string) => void;
  filter?: boolean;
}) {
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const todayIso = useCurrentDate();
  return (
    <div>
      <PageHead title={title} actions={actions} />
      <div className="px-6 max-sm:px-4 pt-4 pb-10 animate-rise">
        {filter && onProjectChange && (
          <div className="flex flex-wrap items-end gap-3 mb-5">
            <label className="block">
              <span className="lbl">Проект</span>
              <Select className="w-auto" value={project ?? ''} onChange={(e) => onProjectChange(e.target.value)}>
                <option value="">Все назначенные</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}
              </Select>
            </label>
            <p className="text-ink-3 pb-2">Дата: {fmt(todayIso)}</p>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function ProjectSummaryTable({ rows }: { rows: ProjectSummary[] }) {
  return (
    <RoleTable
      headers={['Проект', 'Клиенты', 'Тесты', 'Сопровождение', 'Консультации', 'Задачи', 'Пожертвования']}
      rows={rows.map((p) => [p.name, p.clients, p.tests, p.cases, p.consultations, p.tasks, money(p.donations)])}
    />
  );
}

export function LaborTable({ rows }: { rows: Omit<WorkRecord, 'cid'>[] }) {
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  return (
    <RoleTable
      headers={['Дата', 'Сотрудник', 'Работа', 'Проект', 'Количество', 'Стоимость']}
      rows={rows.map((r) => [fmt(r.date), r.by, r.title, projects.find((p) => p.id === r.project)?.short ?? '—', r.quantity ?? 1, money(r.amount)])}
    />
  );
}
