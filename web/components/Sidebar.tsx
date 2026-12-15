import logo from "../assets/logo.png";
import { pendingClaimCount } from "../lib/derive";
import { NAV } from "../nav";
import { signOut } from "../state/auth";
import { snapshot } from "../state/data";
import { ADMIN_VIEWS, navigate, route, STUDENT_VIEWS } from "../state/route";
import { isAdmin, isSignedIn, me, viewer } from "../state/session";
import { cycleTheme, menuOpen, setTheme, theme, THEMES, toggleMini } from "../state/theme";
import { Icon } from "./Icon";

const ROLE_LABELS = { student: "Student", impact: "Impact team", mentor: "Mentor", guest: "" };

const THEME_LABELS = { light: "Light", dark: "Dark", device: "Device" } as const;

export function Sidebar() {
  const signedIn = isSignedIn.value;
  const allowed = NAV.filter(
    (item) =>
      (viewer.value !== "student" || STUDENT_VIEWS.includes(item.view)) &&
      (isAdmin.value || !ADMIN_VIEWS.includes(item.view)),
  );
  const items = signedIn ? allowed : [];
  const pending = pendingClaimCount(snapshot.value);

  return (
    <>
      <button
        id="menu"
        aria-label="Menu"
        onClick={() => {
          menuOpen.value = !menuOpen.value;
        }}
      >
        &#9776;
      </button>
      <aside id="side">
        <button
          id="collapse"
          onClick={toggleMini}
          title="Collapse or expand the menu"
          aria-label="Collapse or expand the menu"
        >
          &#8644;
        </button>
        <div class="brand">
          <img src={logo} alt="Pymble Pride 10 years logo" />
          <b>
            Pymble Pride
            <br />
            Outreach
          </b>
        </div>
        <nav id="nav">
          {items.map((item) => (
            <button
              key={item.view}
              class={route.value.view === item.view ? "on" : ""}
              title={item.label}
              onClick={() => {
                menuOpen.value = false;
                navigate(item.view);
              }}
            >
              <Icon name={item.icon} />
              <span class="lbl">{item.label}</span>
              {item.view === "claims" && pending > 0 ? <span class="pill">{pending}</span> : null}
            </button>
          ))}
        </nav>
        <div class="foot">
          <div id="who">
            {signedIn ? (
              <>
                <div>
                  Signed in as <b>{me.value.username}</b>
                  <br />
                  <span class="mute">
                    {ROLE_LABELS[viewer.value]}
                    {me.value.adminLevel >= 2
                      ? " · Super admin"
                      : me.value.adminLevel === 1
                        ? " · Admin"
                        : ""}
                  </span>
                </div>
                <button
                  class="s"
                  onClick={() => {
                    void signOut();
                  }}
                >
                  Sign out
                </button>
              </>
            ) : null}
          </div>
          <div class="theme" id="theme">
            {THEMES.map((t) => (
              <button
                key={t}
                class={theme.value === t ? "on" : ""}
                onClick={() => {
                  setTheme(t);
                }}
              >
                {THEME_LABELS[t]}
              </button>
            ))}
          </div>
          <button id="themeBtn" onClick={cycleTheme} title="Change theme">
            &#9680;
          </button>
        </div>
      </aside>
    </>
  );
}
