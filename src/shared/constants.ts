export const ROLES = ["student", "impact", "mentor"] as const;
export type Role = (typeof ROLES)[number];

/**
 * Admin levels. An admin manages the list of accounts; a super admin also manages the admins.
 * Super admins are only ever created by the first sign-in, never through the app.
 */
export const ADMIN_LEVEL = { none: 0, admin: 1, super: 2 } as const;

/** Higher number = more access. */
export const ROLE_LEVEL: Record<Role, number> = { student: 0, impact: 1, mentor: 2 };

export const PROGRAMS = ["FRC", "FTC", "FLL", "FGC", "Other"] as const;
export type Program = (typeof PROGRAMS)[number];

export const STATUSES = ["pending", "approved", "rejected"] as const;
export type Status = (typeof STATUSES)[number];

export const EVIDENCE_KINDS = ["Letter", "Photo", "Press", "Document"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const TASK_STATUSES = ["To do", "Doing", "Done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRINT_STATUSES = ["Queued", "Printing", "Done"] as const;
export type PrintStatus = (typeof PRINT_STATUSES)[number];

/** D1 rows hold about 2 MB and base64 adds a third, so files stay under this. */
export const MAX_EVIDENCE_BYTES = 1_400_000;

export const EVIDENCE_MIME_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

/** Rate limits: [maximum attempts, window in seconds]. */
export const LIMITS = {
  login: { max: 5, windowSeconds: 600 },
  loginPerUser: { max: 10, windowSeconds: 600 },
  hoursSubmit: { max: 20, windowSeconds: 3600 },
  hoursEdit: { max: 40, windowSeconds: 3600 },
} as const;

export const SESSION_SECONDS = 12 * 3600;
