import { useState } from "preact/hooks";
import type { Role } from "../../src/shared/constants";
import { Card } from "../components/ui";
import { SelectField, TextField } from "../components/form";
import { useAction } from "../lib/hooks";
import { signIn } from "../state/auth";
import { navigate } from "../state/route";

const ROLE_OPTIONS = [
  { value: "impact", label: "Impact team" },
  { value: "mentor", label: "Mentor" },
] as const satisfies readonly { value: Role; label: string }[];

export function LoginView() {
  const [role, setRole] = useState<Role>("impact");
  const [code, setCode] = useState("");
  const { run, busy } = useAction();

  const submit = () => run(() => signIn(role, code));

  return (
    <Card narrow>
      <h2>Impact team or mentor sign in</h2>
      <SelectField label="I am" value={role} options={ROLE_OPTIONS} onChange={setRole} />
      <TextField
        label="Code"
        type="password"
        autoComplete="off"
        value={code}
        onChange={setCode}
        onEnter={() => void submit()}
      />
      <button class="p" disabled={busy} onClick={() => void submit()}>
        Sign in
      </button>{" "}
      <button
        class="s"
        onClick={() => {
          navigate("claim");
        }}
      >
        Cancel
      </button>
    </Card>
  );
}
