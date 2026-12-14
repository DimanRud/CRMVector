export type RoleBase =
  | 'outreach'
  | 'coord'
  | 'pm'
  | 'psych'
  | 'warehouse'
  | 'director'
  | 'admin'
  | 'fund';

export type ProjectCode = 'hiv_testing' | 'support' | 'rehab_squad' | (string & {});
export type InstitutionType = 'ufic' | 'ik' | 'liu' | 'other';
export type ClientStatus = 'active' | 'overdue' | 'excluded';
export type TestKind = 'hiv' | 'hcv';
export type TestResult = 'negative' | 'positive' | 'invalid';
export type EventType =
  | 'consultation'
  | 'lecture'
  | 'group'
  | 'patient_school'
  | 'outreach'
  | 'rehab_group';
export type TaskStatus = 'open' | 'done' | 'cancelled';
export type SupportDecisionKind = 'accepted' | 'refused' | 'independent';
export type CaseStatus = 'active' | 'closed' | 'refused' | 'independent';
export type CorrectionStatus = 'pending' | 'approved' | 'rejected';
export type GrantLevel = 'none' | 'read' | 'write';
export type GrantForm = 'client' | 'hiv_test' | 'follow_up';
export type FieldType = 'text' | 'number' | 'select' | 'tel' | 'textarea';
export type LeadType = 'individual' | 'company' | 'grant';
export type LeadStage = 'new' | 'contact' | 'proposal' | 'won' | 'lost';
export type TripStatus = 'planned' | 'reported' | 'approved';
export type WorkKind = 'test' | 'event' | 'followup' | 'task' | 'kit' | 'trip' | 'hours' | (string & {});

export interface Institution {
  id: string;
  name: string;
  type: InstitutionType;
}

export interface Project {
  id: ProjectCode;
  name: string;
  short: string;
  color: string;
  budget: number;
  status: 'active' | 'completed' | 'archived';
}

export interface ClientProject {
  code: ProjectCode;
  enrolled: string;
  excluded: string | null;
}

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  extra?: boolean;
  min?: number;
  max?: number;
  options?: FieldOption[];
}

export interface Client {
  id: string;
  uik: string;
  sys: string;
  gender?: 'm' | 'f' | null;
  age?: number | null;
  social?: string;
  citizenship?: string;
  region?: string;
  district?: string;
  pav?: string;
  inst: string | null;
  extra: Record<string, string>;
  projects: ClientProject[];
  created: string;
  last: string;
  planned: string | null;
  status: ClientStatus;
  version: number;
}

export interface EventParticipant {
  cid: string;
  inst: string | null;
  transferred: boolean;
}

export interface CrmEvent {
  id: string;
  type: EventType;
  date: string;
  staff: string;
  inst: string | null;
  topic: string;
  participants: EventParticipant[];
  count: number;
  pav: string;
  comment: string;
}

export interface HivTest {
  id: string;
  cid: string;
  kind: TestKind;
  date: string;
  by: string;
  inst: string | null;
  result?: TestResult;
  repeat: boolean;
  window: boolean;
  comment?: string;
}

export interface FollowUp {
  id: string;
  cid: string;
  date: string;
  staff: string;
  type: string;
  result?: string;
  consent?: boolean;
  comment: string;
}

export interface SupportMilestone {
  key: string;
  date: string;
}

export interface SupportCase {
  id: string;
  cid: string;
  project: ProjectCode;
  by: string;
  date: string;
  decision: SupportDecisionKind;
  status: CaseStatus;
  stages: SupportMilestone[];
  note: string;
  risk?: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface CorrectionRequest {
  id: string;
  entity: 'client' | 'test' | 'followup' | 'event';
  targetId: string;
  cid: string;
  field: string;
  before: unknown;
  value: unknown;
  reason: string;
  status: CorrectionStatus;
  by: string;
  date: string;
  project?: ProjectCode;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface TaskComment {
  text: string;
  at: string;
  by: string;
}

export interface Task {
  id: string;
  title: string;
  project: ProjectCode;
  cid: string | null;
  type: string;
  due: string;
  date: string;
  status: TaskStatus;
  by: string;
  assignee?: string;
  createdBy?: string;
  doneAt?: string;
  comments: TaskComment[];
}

export interface KitDefinition {
  id: string;
  name: string;
  stock: number;
}

export interface KitIssue {
  id: string;
  cid: string;
  project: ProjectCode;
  kit: string;
  quantity: number;
  date: string;
  by: string;
}

export interface SkillRecord {
  id: string;
  skill: string;
  status: 'planned' | 'learning' | 'ready';
  note: string;
  by: string;
  date: string;
}

export interface WorkRecord {
  id: string;
  source: string;
  kind: WorkKind;
  cid?: string;
  project: ProjectCode;
  date: string;
  by: string;
  title: string;
  quantity?: number;
  rate?: number;
  amount: number;
  createdBy?: string;
}

export interface HistoryEntry {
  at: string;
  who: string;
  text: string;
  live?: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  who: string;
  role: RoleBase;
  action: string;
  object: string;
}

export interface RoleDefinition {
  id: string;
  name: string;
  base: RoleBase;
  pages: string[];
  ops: string[];
  active: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  login: string;
  role: string;
  projects: ProjectCode[];
  active: boolean;
  firstLogin: boolean;
  phone?: string;
  duties?: string;
  skills?: string;
}

export interface RatePlan {
  id: string;
  project: ProjectCode;
  kind: WorkKind;
  rate: number;
  unit: string;
}

export interface Good {
  id: string;
  name: string;
  unit: string;
  initial: number;
}

export interface StockMove {
  id: string;
  good?: string;
  kit?: string;
  quantity: number;
  date: string;
  by: string;
  supplier: string;
  note?: string;
  cancelled?: boolean;
  assembly?: string;
}

export interface Assembly {
  id: string;
  kit: string;
  quantity: number;
  date: string;
  by: string;
}

export interface KitRecipe {
  kit: string;
  parts: { good: string; qty: number }[];
}

export interface Trip {
  id: string;
  project: ProjectCode;
  date: string;
  location: string;
  driver: string;
  area: string;
  contact: string;
  staff: string[];
  status: TripStatus;
  by: string;
  hours: number;
  tests: number;
  reportNote?: string;
  reviewNote?: string;
}

export interface Appointment {
  id: string;
  project: ProjectCode;
  cid: string | null;
  title: string;
  type: string;
  assignee: string;
  date: string;
  time: string;
  status: 'planned' | 'done';
  by: string;
}

export interface Consultation {
  id: string;
  cid: string;
  project: ProjectCode;
  date: string;
  request: string;
  diagnostics: string;
  questionnaires: string;
  comment: string;
  score: number | null;
  status: string;
  by: string;
  appointment: string | null;
}

export interface InstitutionContact {
  id: string;
  project: ProjectCode;
  name: string;
  institution: string;
  phone: string;
  note: string;
  by: string;
}

export interface Asset {
  id: string;
  name: string;
  inventory: string;
  user: string;
  note: string;
  date: string;
  by: string;
}

export interface ApiToken {
  id: string;
  name: string;
  preview: string;
  status: 'active' | 'revoked';
  date: string;
  by: string;
}

export interface ErrorLogEntry {
  id: string;
  at: string;
  message: string;
  by: string;
}

export interface Lead {
  id: string;
  name: string;
  type: LeadType;
  stage: LeadStage;
  email: string;
  phone: string;
  consent: boolean;
  note: string;
  date: string;
  by: string;
}

export interface Donation {
  id: string;
  lead: string;
  project: ProjectCode;
  amount: number;
  date: string;
  note: string;
  by: string;
}

export interface Campaign {
  id: string;
  title: string;
  body: string;
  segment: 'all' | LeadType;
  status: 'draft' | 'simulated';
  date: string;
  by: string;
  recipientCount?: number;
  simulatedAt?: string;
}

export type FieldGrants = Partial<Record<GrantForm, Record<string, GrantLevel>>>;

export interface SessionInfo {
  user: UserProfile;
  role: RoleDefinition;
  users: Pick<UserProfile, 'id' | 'name' | 'role' | 'projects'>[];
  projects: ProjectCode[];
  pages: string[];
  ops: string[];
  grants: FieldGrants;
}

export interface ClientFilters {
  q?: string;
  project?: string;
  inst?: string;
  status?: string;
  sort?: 'last' | 'uik' | 'age' | 'inst';
  dir?: 'asc' | 'desc';
  page?: number;
  per?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  per: number;
  pages: number;
}

export interface DashboardSummary {
  metrics: {
    clients: number;
    overdue: number;
    tests: number;
    events: number;
  };
  overdue: Client[];
  upcoming: Client[];
  entries: {
    id: string;
    cid?: string;
    date: string;
    kind: string;
    title: string;
    who?: string;
    href: string;
  }[];
}

export interface ProjectSummary {
  project: ProjectCode;
  name: string;
  status: string;
  budget: number;
  clients: number;
  tests: number;
  cases: number;
  consultations: number;
  tasks: number;
  donations: number;
}
