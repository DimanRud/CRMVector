import { OverviewHomeSection, ProjectsSection, TeamSection, TeamTasksSection, TripsSection, ScheduleSection, ContactsSection, LaborSection, ReportsSection } from './shared';
import { useRoleWorkspace } from './use-role-workspace';

export function CoordHomePage() {
  const ws = useRoleWorkspace();
  return <OverviewHomeSection ws={ws} title="Работа координатора" />;
}

export function CoordSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  switch (section) {
    case 'role-home':
      return <CoordHomePage />;
    case 'projects':
      return <ProjectsSection ws={ws} />;
    case 'team-tasks':
      return <TeamTasksSection ws={ws} />;
    case 'trips':
      return <TripsSection ws={ws} />;
    case 'schedule':
      return <ScheduleSection ws={ws} />;
    case 'team':
      return <TeamSection ws={ws} />;
    case 'contacts':
      return <ContactsSection ws={ws} />;
    case 'labor':
      return <LaborSection ws={ws} />;
    case 'reports':
      return <ReportsSection ws={ws} />;
    default:
      return null;
  }
}
