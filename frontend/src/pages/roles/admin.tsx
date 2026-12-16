import { Plus } from 'lucide-react';
import { fmtDateTime } from '@/lib/utils';
import { Button, Field, Pill, Section, Select } from '@/components/ui';
import { RolePage, RoleTable } from '../role-shared';
import { useRoleWorkspace } from './use-role-workspace';
import {
  CAPABILITY_LABELS,
  GRANT_FORMS,
  KitCatalogSection,
  OverviewHomeSection,
  ProjectsSection,
  ReportsSection,
  TeamSection,
} from './shared';

export function AdminHomePage() {
  const ws = useRoleWorkspace();
  return <OverviewHomeSection ws={ws} title="Обзор системы" />;
}

export function AdminSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  const { openModal, assets, tokens, audit, errors, adminRoles, roleGrants, grantsRole, setGrantsRole, revokeToken, updateGrant, updateCapability, session } = ws;

  switch (section) {
    case 'role-home':
      return <AdminHomePage />;
    case 'projects':
      return <ProjectsSection ws={ws} />;
    case 'team':
      return <TeamSection ws={ws} />;
    case 'kit-catalog':
      return <KitCatalogSection ws={ws} />;
    case 'reports':
      return <ReportsSection ws={ws} />;
    case 'role-settings': {
      const selected = adminRoles.find((r) => r.id === grantsRole) ?? adminRoles[0];
      return (
        <RolePage title="Роли и доступы" filter={false} actions={<><Button onClick={() => openModal('role')}>Добавить роль</Button>{selected && <Button variant="dark" onClick={() => openModal('role', { id: selected.id })}>Изменить роль</Button>}</>}>
          <Field id="grantsRole" label="Роль">
            <Select id="grantsRole" className="w-auto" value={selected?.id ?? ''} onChange={(e) => setGrantsRole(e.target.value)}>
              {adminRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
          <div className="mt-5">
            <RoleTable
              headers={['Поле', 'Уровень доступа']}
              rows={GRANT_FORMS.flatMap(([form, fields]) => fields.map(([key, label]) => [
                label,
                <Select className="h-8 w-auto" aria-label={`${label}: доступ`} value={roleGrants[form]?.[key] ?? 'none'} onChange={(e) => updateGrant.mutate({ roleId: selected!.id, form, key, level: e.target.value as never })}>
                  <option value="none">Нет доступа</option>
                  <option value="read">Просмотр</option>
                  <option value="write">Запись</option>
                </Select>,
              ]))}
            />
          </div>
          {selected && (
            <div className="mt-5">
              <Section title="Действия роли">
                <div className="p-4 flex flex-wrap gap-4">
                  {Object.entries(CAPABILITY_LABELS).map(([op, label]) => (
                    <label key={op} className="inline-flex gap-2 items-center">
                      <input type="checkbox" className="cb" checked={selected.ops.includes(op)} onChange={(e) => updateCapability.mutate({ roleId: selected.id, permission: op, enabled: e.target.checked })} />
                      {label}
                    </label>
                  ))}
                </div>
              </Section>
            </div>
          )}
        </RolePage>
      );
    }
    case 'assets':
      return (
        <RolePage title="Имущество" filter={false} actions={<Button variant="dark" onClick={() => openModal('asset')}><Plus className="w-4 h-4" />Выдать имущество</Button>}>
          <RoleTable headers={['Название', 'Инвентарный №', 'Сотрудник', 'Примечание']} rows={assets.map((r) => [r.name, r.inventory, session?.users.find((u) => u.id === r.user)?.name ?? r.user, r.note])} />
        </RolePage>
      );
    case 'tokens':
      return (
        <RolePage title="API-токены" filter={false} actions={<Button variant="dark" onClick={() => openModal('token')}><Plus className="w-4 h-4" />Создать демо-токен</Button>}>
          <p className="text-ink-3 mb-4">Локальные демонстрационные идентификаторы. Они не дают доступа к API и никуда не отправляются.</p>
          <RoleTable headers={['Название', 'Идентификатор', 'Статус', '']} rows={tokens.map((r) => [r.name, <span className="font-mono">{r.preview}</span>, <Pill label={r.status === 'active' ? 'Активен' : 'Отозван'} tone={r.status === 'active' ? 'ok' : 'gray'} />, r.status === 'active' ? <Button onClick={() => revokeToken.mutate(r.id)}>Отозвать</Button> : null])} />
        </RolePage>
      );
    case 'audit':
      return (
        <RolePage title="Журнал действий" filter={false}>
          <RoleTable headers={['Когда', 'Кто', 'Действие', 'Объект']} rows={audit.map((r) => [fmtDateTime(r.at), r.who, r.action, <span className="font-mono text-[0.6875rem]">{r.object}</span>])} />
        </RolePage>
      );
    case 'error-log':
      return (
        <RolePage title="Ошибки" filter={false}>
          <RoleTable headers={['Когда', 'Пользователь', 'Сообщение']} rows={errors.map((r) => [fmtDateTime(r.at), r.by, <span className="break-all">{r.message}</span>])} empty="Ошибок не зарегистрировано" />
        </RolePage>
      );
    default:
      return null;
  }
}
