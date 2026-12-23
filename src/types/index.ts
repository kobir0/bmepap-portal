export type UserRole = 'executive' | 'admin' | 'supervisor' | 'operator' | 'visitor';
export type UserStatus = 'active' | 'pending' | 'suspended';
export type SurveyKind = 'student' | 'teacher';
export type FieldType = 'radio' | 'checkbox' | 'select' | 'text' | 'textarea' | 'number';

export interface FormField {
  k: string;
  l: string;
  t: FieldType;
  o?: string[];
  other?: boolean;
  hint?: string;
  min?: number;
  max?: number;
  ratioBadge?: boolean;
  step?: string;
  placeholder?: string;
  req?: boolean;
  full?: boolean;
}

export interface FormSection {
  id: string;
  title: string;
  fields: FormField[];
}

export interface SkipRule {
  trigger: string;
  when: (v: unknown) => boolean;
  hide: string[];
}

export interface SerialRange {
  start: number;
  end: number;
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  operatorKey?: string; // One of TEAM names for operators
  passwordHash: string;
  passwordSalt: string;
  avatarColor: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface PublicSessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  operatorKey?: string;
  avatarColor: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface SurveyRecord {
  id: string;
  type: SurveyKind;
  formNo: string;
  instCode: string;
  division?: string;
  district?: string;
  date?: string;
  collectorMember?: string;
  collectorName?: string;
  createdByUserId?: string;
  isDemo?: boolean;
  syncStatus?: 'synced' | 'pending' | 'local' | 'demo';
  _ts: string;
  _upd?: string;
  [key: string]: unknown;
}

export interface AuditEvent {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target?: string;
  detail: string;
  at: string;
}

export interface SyncConfig {
  gsheetUrl: string;
  gsheetToken: string;
  autoSync: boolean;
  lastSyncAt?: number;
  lastVersion?: string;
  cursor: number;
}

export interface PresenceEntry {
  user: string;
  role?: string;
  tabs: number;
  deviceCount: number;
  state: 'active' | 'idle';
  lastSeen: number;
}

export interface PresenceActivity {
  id: string;
  type: 'join' | 'leave';
  user: string;
  at: number;
}

export interface SerialHwmEntry {
  key: string; // `${kind}|${member}`
  value: number;
}

export interface DraftEntry {
  key: string; // `${kind}|${userId}`
  data: Record<string, unknown>;
  updatedAt: string;
}
