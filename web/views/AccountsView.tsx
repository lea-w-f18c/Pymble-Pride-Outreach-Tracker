import { useState } from "preact/hooks";
import type { Role } from "../../src/shared/constants";
import type { UserChange, UserSummary } from "../../src/shared/types";
import { SelectField, TextField } from "../components/form";
import { type Column, DataTable } from "../components/DataTable";
import { Dialog } from "../components/Dialog";
import { Card, Muted, PageBar, Tag } from "../components/ui";
import { client } from "../lib/client";
import { useAction, useLoad } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isSuperAdmin } from "../state/session";
import { flash } from "../state/toast";

const ROLE_OPTIONS = [
  { value: "student", label: "Student (logs only their own hours)" },
  { value: "impact", label: "Impact team (can log for others)" },
  { value: "mentor", label: "Mentor (can log for others and approve)" },
] as const satisfies readonly { value: Role; label: string }[];

const LEVEL_OPTIONS = [
  { value: 0, label: "Not an admin" },
  { value: 1, label: "Admin" },
] as const;

const levelLabel = (level: number) => (level >= 2 ? "Super admin" : level === 1 ? "Admin" : "");

const ROLE_NAMES: Record<Role, string> = {
  student: "Student",
  impact: "Impact team",
  mentor: "Mentor",
};

const COLUMNS: Column<UserSummary>[] = [
  {
    id: "username",
    header: "Username",
    sortBy: (u) => u.username,
    cell: (u) => <b>{u.username}</b>,
  },
  {
    id: "role",
    header: "Role",
    priority: 2,
    sortBy: (u) => ROLE_NAMES[u.role],
    cell: (u) => ROLE_NAMES[u.role],
  },
  {
    id: "admin",
    header: "Admin",
    priority: 3,
    minWidth: 100,
    sortBy: (u) => u.admin_level,
    cell: (u) =>
      levelLabel(u.admin_level) ? <Tag>{levelLabel(u.admin_level)}</Tag> : <Muted>-</Muted>,
  },
  {
    id: "member",
    header: "Member",
    priority: 4,
    minWidth: 150,
    sortBy: (u) => u.student_name,
    cell: (u) => u.student_name ?? <Muted>Not linked</Muted>,
  },
];

function EditAccount({
  user,
  onClose,
  onChanged,
}: {
  user: UserSummary;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [username, setUsername] = useState(user.username);
  const [role, setRole] = useState<Role>(user.role);
  const [member, setMember] = useState(user.student_id ?? 0);
  const [level, setLevel] = useState(Math.min(user.admin_level, 1));
  const [password, setPassword] = useState("");
  const { run, busy } = useAction();
  const students = snapshotSignal.value?.students ?? [];

  const save = async () => {
    const fields: UserChange = {};
    if (username !== user.username) fields.username = username;
    if (role !== user.role) fields.role = role;
    if (member !== (user.student_id ?? 0)) fields.student_id = member || null;
    if (isSuperAdmin.value && level !== Math.min(user.admin_level, 1)) fields.admin_level = level;
    if (password) {
      if (password.length < 8) {
        flash("A new password needs 8 or more characters.", true);
        return;
      }
      fields.password = password;
    }
    if (Object.keys(fields).length === 0) {
      onClose();
      return;
    }
    const saved = await run(async () => {
      await client.changeUser(user.id, fields);
      onChanged();
    }, "Account saved");
    if (saved) onClose();
  };

  const remove = async () => {
    if (!confirm(`Remove ${user.username}'s account?`)) return;
    const removed = await run(async () => {
      await client.deleteUser(user.id);
      onChanged();
    }, "Account removed");
    if (removed) onClose();
  };

  return (
    <Dialog
      title={`Edit ${user.username}`}
      onClose={onClose}
      footer={
        <>
          <button class="d spread" disabled={busy} onClick={() => void remove()}>
            Remove account
          </button>
          <button class="p" disabled={busy} onClick={() => void save()}>
            Save
          </button>
        </>
      }
    >
      <TextField
        label="Username"
        autoComplete="off"
        maxLength={30}
        value={username}
        onChange={setUsername}
      />
      <SelectField label="Role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
      <SelectField
        label="Member (required for students)"
        value={member}
        options={[
          { value: 0, label: "Not linked" },
          ...students.map((s) => ({ value: s.id, label: s.name })),
        ]}
        onChange={setMember}
      />
      {isSuperAdmin.value ? (
        <SelectField label="Admin" value={level} options={LEVEL_OPTIONS} onChange={setLevel} />
      ) : null}
      <TextField
        label="New password (leave empty to keep theirs)"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
      />
      <p class="mute">Changing the password signs them out everywhere.</p>
    </Dialog>
  );
}

function NewAccount({ onAdded }: { onAdded: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("student");
  const [level, setLevel] = useState(0);
  const [member, setMember] = useState(0);
  const { run, busy } = useAction();
  const students = snapshotSignal.value?.students ?? [];

  const add = async () => {
    const added = await run(async () => {
      await client.addUser({
        username,
        password,
        role,
        admin_level: level,
        student_id: member || null,
      });
      onAdded();
    }, "Account created");
    if (added) {
      setUsername("");
      setPassword("");
      setLevel(0);
      setMember(0);
    }
  };

  return (
    <Card>
      <h2>New account</h2>
      <div class="grid">
        <TextField
          label="Username"
          autoComplete="off"
          maxLength={30}
          value={username}
          onChange={setUsername}
        />
        <TextField
          label="Starting password (8 or more characters)"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
        />
        <SelectField label="Role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
        <SelectField
          label="Member (required for students)"
          value={member}
          options={[
            { value: 0, label: "Not linked" },
            ...students.map((s) => ({ value: s.id, label: s.name })),
          ]}
          onChange={setMember}
        />
        {isSuperAdmin.value ? (
          <SelectField label="Admin" value={level} options={LEVEL_OPTIONS} onChange={setLevel} />
        ) : null}
      </div>
      <button class="p" disabled={busy} onClick={() => void add()}>
        Create account
      </button>
      <p class="mute">
        Give them the starting password and ask them to change it under My account. Members come
        from the Students page.
      </p>
    </Card>
  );
}

export function AccountsView() {
  const { state, reload } = useLoad(() => client.users());
  const data = state.status === "ready" ? state.data : null;
  const [editing, setEditing] = useState<UserSummary | null>(null);
  const refresh = () => {
    void reload();
    void reloadData();
  };

  return (
    <>
      <PageBar title="Accounts" />
      <NewAccount onAdded={refresh} />
      <Card>
        <h2>Everyone with an account</h2>
        {data ? (
          <DataTable
            label="Accounts"
            rows={data}
            rowKey={(user) => user.id}
            columns={COLUMNS}
            initialSort={{ column: "username", dir: "asc" }}
            empty="No accounts yet."
            actions={[
              {
                label: (user) => `Edit ${user.username}`,
                icon: "edit",
                onClick: setEditing,
                show: (user) => user.manageable,
              },
            ]}
          />
        ) : null}
      </Card>
      {editing ? (
        <EditAccount
          key={editing.id}
          user={editing}
          onClose={() => {
            setEditing(null);
          }}
          onChanged={refresh}
        />
      ) : null}
    </>
  );
}
