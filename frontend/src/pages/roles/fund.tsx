import { Plus } from 'lucide-react';
import { fmt, money } from '@/lib/utils';
import { LEAD_STAGES, LEAD_TYPES } from '@/mocks/seed';
import { Button, GridMetrics, Pill, Select } from '@/components/ui';
import { RolePage, RoleTable, ProjectSummaryTable } from '../role-shared';
import { useRoleWorkspace } from './use-role-workspace';

export function FundHomePage() {
  const ws = useRoleWorkspace();
  const { openModal, fundSummary, campaigns } = ws;
  if (!fundSummary) return null;
  return (
    <RolePage title="Фандрайзинг" actions={<Button variant="dark" onClick={() => openModal('lead')}><Plus className="w-4 h-4" />Новый лид</Button>} filter={false}>
      <GridMetrics items={[['Лидов', fundSummary.leads], ['Успешных', fundSummary.won], ['Пожертвования', money(fundSummary.total)], ['Рассылок', campaigns.length]]} />
      <p className="text-ink-3 mb-4">Лиды и пожертвования отделены от клиентских и медицинских записей.</p>
      <ProjectSummaryTable rows={fundSummary.projects} />
    </RolePage>
  );
}

export function FundSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  const { openModal, inScope, leads, donations, campaigns, fundSummary, projects, month, leadType, setLeadType, filterProps } = ws;
  switch (section) {
    case 'role-home':
      return <FundHomePage />;
    case 'leads': {
      const rows = leads.filter((r) => leadType === 'all' || r.type === leadType);
      return (
        <RolePage title="Лиды" filter={false} actions={<Button variant="dark" onClick={() => openModal('lead')}><Plus className="w-4 h-4" />Добавить лида</Button>}>
          <Select className="w-auto mb-5" aria-label="Тип лида" value={leadType} onChange={(e) => setLeadType(e.target.value)}>
            <option value="all">Все типы</option>
            {LEAD_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
          <RoleTable headers={['Лид', 'Тип', 'Этап', 'Контакт / согласие', '']} rows={rows.map((r) => [r.name, LEAD_TYPES.find(([k]) => k === r.type)?.[1], LEAD_STAGES.find(([k]) => k === r.stage)?.[1], <>{r.email || r.phone || '—'}<br /><Pill label={r.consent ? 'Есть согласие' : 'Нет согласия'} tone={r.consent ? 'ok' : 'gray'} /></>, <Button onClick={() => openModal('lead', { id: r.id })}>Изменить</Button>])} />
        </RolePage>
      );
    }
    case 'donations': {
      const rows = inScope(donations);
      return (
        <RolePage title="Пожертвования" {...filterProps} actions={<Button variant="dark" onClick={() => openModal('donation')} disabled={!leads.length}><Plus className="w-4 h-4" />Учесть пожертвование</Button>}>
          <GridMetrics items={[['Всего', money(rows.reduce((n, r) => n + r.amount, 0))], ['Записей', rows.length], ['Доноров', new Set(rows.map((r) => r.lead)).size], ['За месяц', money(rows.filter((r) => r.date.startsWith(month)).reduce((n, r) => n + r.amount, 0))]]} />
          <RoleTable headers={['Дата', 'Донор', 'Проект', 'Сумма']} rows={rows.map((r) => [fmt(r.date), leads.find((l) => l.id === r.lead)?.name ?? r.lead, projects.find((p) => p.id === r.project)?.short, money(r.amount)])} />
        </RolePage>
      );
    }
    case 'campaigns':
      return (
        <RolePage title="Рассылки" filter={false} actions={<Button variant="dark" onClick={() => openModal('campaign')}><Plus className="w-4 h-4" />Новый черновик</Button>}>
          <p className="text-ink-3 mb-4">«Демо-отправка» только меняет локальный статус; настоящих писем нет.</p>
          <RoleTable headers={['Тема', 'Сегмент', 'Статус', '']} rows={campaigns.map((r) => [r.title, r.segment === 'all' ? 'Все с согласием' : LEAD_TYPES.find(([k]) => k === r.segment)?.[1], <Pill label={r.status === 'draft' ? 'Черновик' : 'Демо-отправка'} tone={r.status === 'draft' ? 'gray' : 'ok'} />, <Button onClick={() => openModal('campaign-preview', { id: r.id })}>Открыть</Button>])} />
        </RolePage>
      );
    case 'fund-reports':
      if (!fundSummary) return null;
      return (
        <RolePage title="Результаты фандрайзинга" {...filterProps}>
          <GridMetrics items={[['Лидов', fundSummary.leads], ['Успешных', fundSummary.won], ['Пожертвования', money(fundSummary.total)], ['Рассылки (демо)', campaigns.filter((c) => c.status === 'simulated').length]]} />
          <ProjectSummaryTable rows={inScope(fundSummary.projects)} />
        </RolePage>
      );
    default:
      return null;
  }
}
