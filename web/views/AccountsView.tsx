import { useState } from "preact/hooks";
import type { Role } from "../../src/shared/constants";
import type { UserSummary } from "../../src/shared/types";
import { Select, SelectField, TextField } from "../components/form";
import { Actions, Card, Empty, Muted, PageBar, Row, Tag } from "../components/ui";
import { client } from "../lib/client";
import { useAction, useLoad } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isSuperAdmin } from "../state/session";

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

function AccountRow({ user, onChanged }: { user: UserSummary; onChanged: () => void }) {
  const [password, setPassword] = useState("");
  const { run, busy } = useAction();

  const change = (fields: Parameters<typeof client.changeUser>[1], message: string) =>
    run(async () => {
      await client.changeUser(user.id, fields);
      onChanged();
    }, message);

  const remove = async () => {
    if (!confirm(`Remove ${user.username}'s account?`)) return;
    await run(async () => {
      await client.deleteUser(user.id);
      onChanged();
    }, "Account removed");
  };

  return (
    <Row>
      <span>
        <b>{user.username}</b>{" "}
        {levelLabel(user.admin_level) ? <Tag>{levelLabel(user.admin_level)}</Tag> : null}
        <br />
        <Muted>
          {user.student_name ? `Member: ${user.student_name}` : "Not linked to a member"}
        </Muted>
      </span>
      {user.manageable ? (
        <Actions>
          <Select
            value={user.role}
            options={ROLE_OPTIONS.map((o) => ({
              value: o.value,
              label: o.label.split(" (")[0] ?? o.label,
            }))}
            onChange={(role) => void change({ role }, "Role changed")}
          />
          {isSuperAdmin.value ? (
            <Select
              value={Math.min(user.admin_level, 1)}
              options={LEVEL_OPTIONS}
              onChange={(admin_level) => void change({ admin_level }, "Admin setting changed")}
            />
          ) : null}
          <input
            type="password"
            placeholder="New password"
            aria-label={`New password for ${user.username}`}
            autoComplete="new-password"
            value={password}
            onInput={(e) => {
              setPassword(e.currentTarget.value);
            }}
          />
          <button
            class="s"
            disabled={busy || password.length < 8}
            onClick={() =>
              void change({ password }, "Password reset").then(() => {
                setPassword("");
              })
            }
          >
            Reset password
          </button>
          <button class="d" disabled={busy} onClick={() => void remove()}>
            Remove
          </button>
        </Actions>
      ) : (
        <Muted>{user.admin_level >= 2 ? "Only they can change this" : ""}</Muted>
      )}
    </Row>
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
        {data?.map((user) => (
          <AccountRow key={user.id} user={user} onChanged={refresh} />
        ))}
        {data?.length === 0 ? <Empty>No accounts yet.</Empty> : null}
      </Card>
    </>
  );
}
