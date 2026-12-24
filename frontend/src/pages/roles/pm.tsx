import { Button, Pill } from '@/components/ui';
import { RolePage, RoleTable } from '../role-shared';
import { STAGES } from '@/mocks/seed';
import { OverviewHomeSection, ProjectsSection, TeamSection, TeamTasksSection } from './shared';
import { useRoleWorkspace } from './use-role-workspace';

export function PmHomePage() {
  const ws = useRoleWorkspace();
  return <OverviewHomeSection ws={ws} title="Мои проекты" />;
}

export function PmSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  const { openModal, cases, clientsPage, filterProps } = ws;
  switch (section) {
    case 'role-home':
      return <PmHomePage />;
    case 'projects':
      return <ProjectsSection ws={ws} />;
    case 'team-tasks':
      return <TeamTasksSection ws={ws} />;
    case 'team':
      return <TeamSection ws={ws} />;
    case 'case-reviews':
      return (
        <RolePage title="Сопровождение клиентов" {...filterProps}>
          <RoleTable
            headers={['Клиент', 'Этапы', 'Статус', '']}
            rows={cases.map((r) => [clientsPage?.items.find((c) => c.id === r.cid)?.uik ?? r.cid, `${r.stages.length} / ${STAGES.length}`, <Pill label={r.status === 'closed' ? 'Завершено' : r.risk ? 'Риск' : r.status === 'active' ? 'Активно' : r.decision} tone={r.status === 'closed' ? 'ok' : r.risk ? 'warn' : 'gray'} />, r.status === 'active' ? <Button onClick={() => openModal('caseReview', { id: r.id })}>Решение</Button> : null])}
          />
        </RolePage>
      );
    default:
      return null;
  }
}
