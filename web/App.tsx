import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Sidebar } from "./components/Sidebar";
import { ToastHost } from "./components/ToastHost";
import { errorMessage } from "./lib/format";
import { reloadData, snapshot } from "./state/data";
import { route } from "./state/route";
import { isSignedIn, isStudent } from "./state/session";
import { flash } from "./state/toast";
import { AccountsView } from "./views/AccountsView";
import { AccountView } from "./views/AccountView";
import { CalendarView } from "./views/CalendarView";
import { ClaimsView } from "./views/ClaimsView";
import { ClaimView } from "./views/ClaimView";
import { HelpView } from "./views/HelpView";
import { LoginView } from "./views/LoginView";
import { MapView } from "./views/MapView";
import { MyHoursView } from "./views/MyHoursView";
import { ProjectsView } from "./views/projects/ProjectsView";
import { QuickStatsView } from "./views/QuickStatsView";
import { SessionsView } from "./views/sessions/SessionsView";
import { StudentsView } from "./views/StudentsView";
import { SummaryView } from "./views/SummaryView";
import { TeamsView } from "./views/TeamsView";
import { WorkshopView } from "./views/WorkshopView";

const VIEWS: Record<string, ComponentType> = {
  login: LoginView,
  claim: ClaimView,
  mine: MyHoursView,
  quick: QuickStatsView,
  sessions: SessionsView,
  claims: ClaimsView,
  projects: ProjectsView,
  students: StudentsView,
  teams: TeamsView,
  map: MapView,
  cal: CalendarView,
  work: WorkshopView,
  summary: SummaryView,
  docs: HelpView,
  accounts: AccountsView,
  account: AccountView,
};

function ViewHost({ retry }: { retry: () => void }) {
  const View = VIEWS[route.value.view];
  if (!View) return null;
  // Staff screens read the team snapshot, so wait for it (or offer a retry if loading failed).
  if (isSignedIn.value && !isStudent.value && !snapshot.value && route.value.view !== "login") {
    return (
      <div class="card narrow">
        <p>Could not load the team data.</p>
        <button class="p" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }
  return <View />;
}

export function App() {
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    reloadData()
      .catch((error: unknown) => {
        flash(errorMessage(error), true);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(load, []);

  // The sign-in page stands alone: no menu, just a centred card.
  if (!isSignedIn.value && route.value.view === "login") {
    return (
      <>
        <main id="login-page">{loading ? <p class="mute">Loading...</p> : <LoginView />}</main>
        <ToastHost />
      </>
    );
  }

  return (
    <>
      <Sidebar />
      <main id="app">{loading ? <p class="mute">Loading...</p> : <ViewHost retry={load} />}</main>
      <ToastHost />
    </>
  );
}
