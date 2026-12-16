import type { ComponentType } from 'react';
import type { RoleBase } from '@/types/domain';
import { AdminSectionPage } from './admin';
import { CoordSectionPage } from './coord';
import { DirectorSectionPage } from './director';
import { FundSectionPage } from './fund';
import { OutreachRoleSectionPage } from './outreach';
import { PmSectionPage } from './pm';
import { PsychSectionPage } from './psych';
import { WarehouseSectionPage } from './warehouse';

export const ROLE_SECTION_PAGES: Record<RoleBase, ComponentType<{ section: string }>> = {
  admin: AdminSectionPage,
  coord: CoordSectionPage,
  pm: PmSectionPage,
  psych: PsychSectionPage,
  warehouse: WarehouseSectionPage,
  director: DirectorSectionPage,
  fund: FundSectionPage,
  outreach: OutreachRoleSectionPage,
};
