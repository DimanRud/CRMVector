import type { RoleBase } from '@/types/domain';

export interface RoleCredential {
  role: RoleBase;
  roleName: string;
  login: string;
  password: string;
}

export const ROLE_CREDENTIALS: readonly RoleCredential[] = [
  { role: 'admin', roleName: 'Суперадминистратор', login: 'admin', password: 'admin' },
  { role: 'director', roleName: 'Директор', login: 'diradmin', password: 'diradmin' },
  { role: 'outreach', roleName: 'Аутрич-сотрудник', login: 'atradmin', password: 'atradmin' },
  { role: 'coord', roleName: 'Координатор', login: 'crdadmin', password: 'crdadmin' },
  { role: 'pm', roleName: 'Руководитель проекта', login: 'rukadmin', password: 'rukadmin' },
  { role: 'psych', roleName: 'Психолог', login: 'psyadmin', password: 'psyadmin' },
  { role: 'warehouse', roleName: 'Склад', login: 'skladmin', password: 'skladmin' },
  { role: 'fund', roleName: 'Фандрайзер', login: 'fndadmin', password: 'fndadmin' },
];
