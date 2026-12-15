import type { EvidenceKind, PrintStatus, Program, Role, Status, TaskStatus } from "./constants";

/** Shapes returned by the API. The frontend imports these so a change here breaks its build. */

export interface Team {
  id: number;
  program: Program;
  number: string;
  name: string;
}

export interface Student {
  id: number;
  name: string;
}

export interface HelpedTeam extends Team {
  location_text: string | null;
  lat: number | null;
  lng: number | null;
  contact_email: string | null;
  notes: string | null;
}

export interface EvidenceItem {
  id: number;
  activity_id: number;
  kind: EvidenceKind;
  title: string;
  filename: string;
  mime: string;
  size_bytes: number;
  created_at: string;
}

export interface HourEntry {
  id: number;
  activity_id: number;
  student_id: number | null;
  student_name: string | null;
  submitted_name: string;
  minutes: number;
  note: string | null;
  status: Status;
  submitted_at: string;
  team_ids: number[];
}

export interface Activity {
  id: number;
  name: string;
  type: string;
  date: string;
  people_reached: number;
  other_teams_helped: number;
  location_text: string | null;
  status: Status;
  comment: string | null;
  team_ids: number[];
  helped_team_ids: number[];
  entries: HourEntry[];
  approved_minutes: number;
  pending_entries: number;
  evidence: EvidenceItem[];
  /** The Projects page group this session is in, if any. */
  group_id: number | null;
  pinned: boolean;
  description: string;
}

export interface ProjectGroup {
  id: number;
  name: string;
  pinned: boolean;
  description: string;
}

export interface CalendarEvent {
  id: number;
  title: string;
  event_date: string;
  place: string | null;
  notes: string | null;
}

export interface Task {
  id: number;
  title: string;
  owner_name: string | null;
  due_date: string | null;
  status: TaskStatus;
}

export interface PrintJob {
  id: number;
  part: string;
  material: string | null;
  grams: number;
  status: PrintStatus;
}

export interface Snapshot {
  role: Role;
  teams: Team[];
  students: Student[];
  helped_teams: HelpedTeam[];
  activities: Activity[];
  groups: ProjectGroup[];
  calendar: CalendarEvent[];
  tasks: Task[];
  prints: PrintJob[];
}

export interface PublicActivity {
  id: number;
  name: string;
  type: string;
  date: string;
}

export interface OwnEntry {
  id: number;
  activity_id: number;
  activity_name: string;
  activity_date: string;
  minutes: number;
  note: string | null;
  status: Status;
  team_ids: number[];
}

export interface Totals {
  activities: number;
  hours: number;
  people_reached: number;
  teams_helped: number;
  students: number;
  pending_activities: number;
  pending_hours: number;
}

export interface TeamRanking {
  team_id: number;
  program: Program;
  number: string;
  name: string;
  activities: number;
  people_reached: number;
  teams_helped: number;
  hours: number;
  rank: number;
}

export interface Stats {
  totals: Totals;
  team_ranking: TeamRanking[];
  by_month: { month: string; hours: number; activities: number }[];
  by_type: { type: string; hours: number; activities: number }[];
  top_students: { student_id: number; name: string; hours: number; activities: number }[];
}

export interface LoginResponse {
  token: string;
  role: Role;
  username: string;
  /** 0 = none, 1 = admin, 2 = super admin. */
  admin_level: number;
  student_id: number | null;
  expires_at: number;
}

/** One row of the accounts list. `manageable` says whether the viewer may change or remove it. */
export interface UserSummary {
  id: number;
  username: string;
  role: Role;
  admin_level: number;
  student_id: number | null;
  student_name: string | null;
  manageable: boolean;
}

export interface UserInput {
  username: string;
  password: string;
  role: Role;
  admin_level?: number;
  student_id?: number | null;
}

export interface UserChange {
  username?: string;
  role?: Role;
  admin_level?: number;
  password?: string;
  student_id?: number | null;
}

export interface ConfigResponse {
  /** True when the Worker has a LocationIQ key, so the map can draw tiles through it. */
  map_enabled: boolean;
}

export interface SubmitHoursResponse {
  ok: true;
  id: number;
  key: string;
}

// ---------- request bodies, as the frontend sends them ----------

export interface ActivityInput {
  name: string;
  type: string;
  date: string;
  people_reached?: number;
  other_teams_helped?: number;
  location_text?: string;
  team_ids?: number[];
  helped_team_ids?: number[];
}

export interface HoursInput {
  activity_id: number;
  hours: number;
  team_ids: number[];
  note?: string;
}

export interface SubmitHoursInput extends HoursInput {
  /** The registered member the hours are for. */
  student_id?: number;
}

/** A registered member, as shown in the name picker. Nothing else about them leaves the server. */
export interface PublicStudent {
  id: number;
  name: string;
}

export interface EditHoursInput extends HoursInput {
  key: string;
}

export interface OwnClaimKey {
  id: number;
  key: string;
}

export interface TeamInput {
  program: Program;
  number: string;
  name: string;
}

export interface HelpedTeamInput extends TeamInput {
  location_text?: string;
  contact_email?: string;
  notes?: string;
}

export type PlannerKind = "calendar" | "tasks" | "prints";
