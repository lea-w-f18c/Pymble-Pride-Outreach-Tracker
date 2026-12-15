import type { Status } from "../../src/shared/constants";
import type {
  ActivityInput,
  ConfigResponse,
  EditHoursInput,
  HelpedTeamInput,
  LoginResponse,
  OwnClaimKey,
  OwnEntry,
  PlannerKind,
  PublicActivity,
  PublicStudent,
  Snapshot,
  Stats,
  SubmitHoursInput,
  SubmitHoursResponse,
  Team,
  TeamInput,
  UserChange,
  UserInput,
  UserSummary,
} from "../../src/shared/types";
import { request, requestBlob } from "./api";

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body });
const patch = <T>(path: string, body: unknown) => request<T>(path, { method: "PATCH", body });
const remove = (path: string) => request<{ ok: true }>(path, { method: "DELETE" });

/** Every call the app makes to the Worker, with its request and response types in one place. */
export const client = {
  // session
  login: (username: string, password: string) =>
    post<LoginResponse>("/api/login", { username, password }),
  logout: () => post<{ ok: true }>("/api/logout"),
  config: () => request<ConfigResponse>("/api/config"),

  // students (no sign-in)
  publicTeams: () => request<Team[]>("/api/public/teams"),
  publicActivities: () => request<PublicActivity[]>("/api/public/activities"),
  publicStudents: () => request<PublicStudent[]>("/api/public/students"),
  submitHours: (input: SubmitHoursInput) => post<SubmitHoursResponse>("/api/public/hours", input),
  ownEntries: (entries: OwnClaimKey[]) => post<OwnEntry[]>("/api/public/mine", { entries }),
  editOwnHours: (id: number, input: EditHoursInput) =>
    patch<{ ok: true }>(`/api/public/hours/${String(id)}`, input),
  withdrawOwnHours: (id: number, key: string) =>
    request<{ ok: true }>(`/api/public/hours/${String(id)}`, { method: "DELETE", body: { key } }),

  // staff
  snapshot: () => request<Snapshot>("/api/data"),
  stats: () => request<Stats>("/api/stats"),
  createActivity: (input: ActivityInput) => post<{ id: number }>("/api/activities", input),
  updateActivity: (id: number, input: Partial<ActivityInput>) =>
    patch<{ ok: true }>(`/api/activities/${String(id)}`, input),
  deleteActivity: (id: number) => remove(`/api/activities/${String(id)}`),
  reviewActivity: (id: number, status: Status, comment: string) =>
    post<{ ok: true }>(`/api/activities/${String(id)}/review`, { status, comment }),
  reviewHours: (id: number, status: Status, studentId?: number) =>
    post<{ ok: true }>(`/api/hours/${String(id)}/review`, { status, student_id: studentId }),

  uploadEvidence: (activityId: number, form: FormData) =>
    request<{ id: number }>(`/api/activities/${String(activityId)}/evidence`, {
      method: "POST",
      form,
    }),
  evidenceFile: (id: number) => requestBlob(`/api/evidence/${String(id)}/file`),
  deleteEvidence: (id: number) => remove(`/api/evidence/${String(id)}`),
  exportCsv: (name: string) => requestBlob(`/api/export/${name}.csv`),
  mapTile: (z: number, x: number, y: number) =>
    requestBlob(`/api/tiles/${String(z)}/${String(x)}/${String(y)}`),

  addGroup: (name: string) => post<{ id: number }>("/api/groups", { name }),
  pinGroup: (id: number, pinned: boolean) =>
    patch<{ ok: true }>(`/api/groups/${String(id)}`, { pinned }),
  describeGroup: (id: number, description: string) =>
    patch<{ ok: true }>(`/api/groups/${String(id)}`, { description }),
  deleteGroup: (id: number) => remove(`/api/groups/${String(id)}`),
  organiseActivity: (
    id: number,
    change: { group_id?: number | null; pinned?: boolean; description?: string },
  ) => patch<{ ok: true }>(`/api/activities/${String(id)}/organise`, change),

  users: () => request<UserSummary[]>("/api/users"),
  addUser: (input: UserInput) => post<{ id: number }>("/api/users", input),
  changeUser: (id: number, change: UserChange) =>
    patch<{ ok: true }>(`/api/users/${String(id)}`, change),
  deleteUser: (id: number) => remove(`/api/users/${String(id)}`),
  changePassword: (current_password: string, new_password: string) =>
    post<{ ok: true }>("/api/account/password", { current_password, new_password }),

  addStudent: (name: string) => post<{ id: number }>("/api/students", { name }),
  deleteStudent: (id: number) => remove(`/api/students/${String(id)}`),
  addTeam: (input: TeamInput) => post<{ id: number }>("/api/teams", input),
  deleteTeam: (id: number) => remove(`/api/teams/${String(id)}`),
  addHelpedTeam: (input: HelpedTeamInput) =>
    post<{ id: number; geocoded: boolean }>("/api/helped-teams", input),
  setHelpedTeamPlace: (id: number, location: string) =>
    patch<{ ok: true }>(`/api/helped-teams/${String(id)}`, { location_text: location }),
  deleteHelpedTeam: (id: number) => remove(`/api/helped-teams/${String(id)}`),

  addPlannerItem: (kind: PlannerKind, fields: Record<string, string | number>) =>
    post<{ id: number }>(`/api/${kind}`, fields),
  updatePlannerItem: (kind: PlannerKind, id: number, fields: Record<string, string | number>) =>
    patch<{ ok: true }>(`/api/${kind}/${String(id)}`, fields),
  deletePlannerItem: (kind: PlannerKind, id: number) => remove(`/api/${kind}/${String(id)}`),
};
