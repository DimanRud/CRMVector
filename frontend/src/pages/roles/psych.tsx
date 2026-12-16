import { Plus } from 'lucide-react';
import { DEMO_TODAY, fmt } from '@/lib/utils';
import { Button, GridMetrics } from '@/components/ui';
import { RolePage, RoleTable } from '../role-shared';
import { ConsultationsSection, ScheduleSection } from './shared';
import { useRoleWorkspace } from './use-role-workspace';

export function PsychHomePage() {
  const ws = useRoleWorkspace();
  const { openModal, appointments, consultations, clientsPage } = ws;
  const planned = appointments.filter((a) => a.status === 'planned');
  return (
    <RolePage title="Работа психолога" actions={<Button variant="dark" onClick={() => openModal('consultation')}><Plus className="w-4 h-4" />Новая консультация</Button>} filter={false}>
      <GridMetrics items={[['Консультаций', consultations.length], ['Клиентов', new Set(consultations.map((c) => c.cid)).size], ['Запланировано', planned.length], ['За демо-день', consultations.filter((c) => c.date === DEMO_TODAY).length]]} />
      <p className="text-ink-3 mb-4">Записи консультаций видны только проводившему их психологу. Другие роли получают числовые показатели.</p>
      <RoleTable headers={['Ближайшая запись', 'Дата', 'Клиент']} rows={planned.slice(0, 5).map((a) => [a.title, `${fmt(a.date)} ${a.time}`, clientsPage?.items.find((c) => c.id === a.cid)?.uik ?? '—'])} />
    </RolePage>
  );
}

export function PsychSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  const { consultations, clientsPage, filterProps } = ws;
  switch (section) {
    case 'role-home':
      return <PsychHomePage />;
    case 'consultations':
      return <ConsultationsSection ws={ws} />;
    case 'schedule':
      return <ScheduleSection ws={ws} />;
    case 'psych-dynamics': {
      const rows = (clientsPage?.items ?? [])
        .map((c) => ({ c, records: consultations.filter((r) => r.cid === c.id).sort((a, b) => a.date.localeCompare(b.date)) }))
        .filter((r) => r.records.length > 0);
      return (
        <RolePage title="Динамика клиентов" {...filterProps}>
          <p className="text-ink-3 mb-4">Самооценка 0–10 введена для демонстрации динамики. Это не диагностическая шкала.</p>
          <RoleTable
            headers={['Клиент', 'Консультации', 'Первая / последняя', 'Самооценка по датам']}
            rows={rows.map((r) => [r.c.uik, r.records.length, `${fmt(r.records[0]!.date)} / ${fmt(r.records.at(-1)!.date)}`, r.records.filter((s) => s.score !== null).map((s) => `${fmt(s.date)}: ${s.score}`).join(', ') || 'Не указана'])}
          />
        </RolePage>
      );
    }
    default:
      return null;
  }
}
