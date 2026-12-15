import { useState } from "preact/hooks";
import { TextField } from "../components/form";
import { Card, PageBar } from "../components/ui";
import { client } from "../lib/client";
import { useAction } from "../lib/hooks";
import { me, viewer } from "../state/session";
import { flash } from "../state/toast";

const ROLE_LABELS = {
  student: "Student",
  impact: "Impact team",
  mentor: "Mentor",
  guest: "",
} as const;

export function AccountView() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const { run, busy } = useAction();

  const save = async () => {
    if (next !== again) {
      flash("The new passwords do not match.", true);
      return;
    }
    const saved = await run(async () => {
      await client.changePassword(current, next);
    }, "Password changed");
    if (saved) {
      setCurrent("");
      setNext("");
      setAgain("");
    }
  };

  return (
    <>
      <PageBar title="My account" />
      <Card>
        <p>
          <b>{me.value.username}</b> &middot; {ROLE_LABELS[viewer.value]}
          {me.value.adminLevel >= 2
            ? " · Super admin"
            : me.value.adminLevel === 1
              ? " · Admin"
              : ""}
        </p>
        <h2>Change password</h2>
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={setCurrent}
        />
        <TextField
          label="New password (8 or more characters)"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={setNext}
        />
        <TextField
          label="New password again"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={setAgain}
          onEnter={() => void save()}
        />
        <button class="p" disabled={busy} onClick={() => void save()}>
          Change password
        </button>
        <p class="mute">Changing it signs you out on any other device.</p>
      </Card>
    </>
  );
}
