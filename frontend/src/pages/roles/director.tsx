import {
  ActsSection,
  LaborSection,
  OverviewHomeSection,
  PayrollSection,
  ProjectsSection,
  RatesSection,
  ReportsSection,
  TeamSection,
  TeamTasksSection,
} from './shared';
import { useRoleWorkspace } from './use-role-workspace';

export function DirectorHomePage() {
  const ws = useRoleWorkspace();
  return <OverviewHomeSection ws={ws} title="Обзор фонда" />;
}

export function DirectorSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  switch (section) {
    case 'role-home':
      return <DirectorHomePage />;
    case 'projects':
      return <ProjectsSection ws={ws} />;
    case 'team-tasks':
      return <TeamTasksSection ws={ws} />;
    case 'team':
      return <TeamSection ws={ws} />;
    case 'payroll':
      return <PayrollSection ws={ws} />;
    case 'acts':
      return <ActsSection ws={ws} />;
    case 'rates':
      return <RatesSection ws={ws} />;
    case 'labor':
      return <LaborSection ws={ws} />;
    case 'reports':
      return <ReportsSection ws={ws} />;
    default:
      return null;
  }
}
