import { useState } from "preact/hooks";
import logo from "../assets/logo.png";
import { Card } from "../components/ui";
import { TextField } from "../components/form";
import { useAction } from "../lib/hooks";
import { signIn } from "../state/auth";

export function LoginView() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { run, busy } = useAction();

  const submit = () => run(() => signIn(username, password));

  return (
    <div class="login-box">
      <img class="login-logo" src={logo} alt="Pymble Pride 10 years logo" />
      <h1>Pymble Pride Outreach Tracker</h1>
      <Card>
        <h2>Sign in</h2>
        <TextField
          label="Username"
          autoComplete="username"
          maxLength={30}
          value={username}
          onChange={setUsername}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          onEnter={() => void submit()}
        />
        <button class="p" disabled={busy} onClick={() => void submit()}>
          Sign in
        </button>
        <p class="mute">Forgot your password? Ask an admin to reset it.</p>
      </Card>
    </div>
  );
}
