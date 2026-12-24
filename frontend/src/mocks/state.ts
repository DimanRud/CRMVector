import type {
  ApiToken,
  Appointment,
  Assembly,
  Asset,
  AuditEntry,
  Campaign,
  Client,
  Consultation,
  CorrectionRequest,
  CrmEvent,
  Donation,
  ErrorLogEntry,
  FieldGrants,
  FollowUp,
  Good,
  HistoryEntry,
  HivTest,
  InstitutionContact,
  KitDefinition,
  KitIssue,
  KitRecipe,
  Lead,
  Project,
  RatePlan,
  RoleDefinition,
  SkillRecord,
  StockMove,
  SupportCase,
  Task,
  Trip,
  UserProfile,
  WorkRecord,
} from '@/types/domain';

export interface CrmState {
  clients: Client[];
  tests: HivTest[];
  events: CrmEvent[];
  followups: FollowUp[];
  cases: SupportCase[];
  corrections: CorrectionRequest[];
  tasks: Task[];
  kits: KitIssue[];
  skills: SkillRecord[];
  work: WorkRecord[];
  history: Record<string, HistoryEntry[]>;
  roles: RoleDefinition[];
  projectCatalog: Project[];
  users: UserProfile[];
  grants: Record<string, FieldGrants>;
  ratePlans: RatePlan[];
  goods: Good[];
  kitCatalog: KitDefinition[];
  recipes: KitRecipe[];
  trips: Trip[];
  appointments: Appointment[];
  consultations: Consultation[];
  receipts: StockMove[];
  goodsMoves: StockMove[];
  assemblies: Assembly[];
  contacts: InstitutionContact[];
  assets: Asset[];
  tokens: ApiToken[];
  audit: AuditEntry[];
  errors: ErrorLogEntry[];
  leads: Lead[];
  donations: Donation[];
  campaigns: Campaign[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const clone = <T>(value: T): T => structuredClone(value);
