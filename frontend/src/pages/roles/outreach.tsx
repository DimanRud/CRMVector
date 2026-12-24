import { ScheduleSection, TripsSection } from './shared';
import { useRoleWorkspace } from './use-role-workspace';

export function OutreachRoleSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  switch (section) {
    case 'my-trips':
      return <TripsSection ws={ws} mine />;
    case 'schedule':
      return <ScheduleSection ws={ws} />;
    default:
      return null;
  }
}
