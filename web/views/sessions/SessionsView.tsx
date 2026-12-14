import { useState } from "preact/hooks";
import { PageBar } from "../../components/ui";
import { snapshot as snapshotSignal } from "../../state/data";
import { navigate, route } from "../../state/route";
import { SessionCard } from "./SessionCard";
import { SessionForm } from "./SessionForm";

/** #/sessions lists them; #/sessions/new and #/sessions/edit/<id> show the form. */
export function SessionsView() {
  const snapshot = snapshotSignal.value;
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  if (!snapshot) return null;

  const [mode, id] = route.value.params;
  if (mode === "new") return <SessionForm snapshot={snapshot} existing={null} />;
  if (mode === "edit") {
    const existing = snapshot.activities.find((a) => a.id === Number(id));
    if (existing) return <SessionForm snapshot={snapshot} existing={existing} />;
  }

  const needle = query.toLowerCase();
  const shown = snapshot.activities.filter(
    (a) => !needle || `${a.name} ${a.type} ${a.date}`.toLowerCase().includes(needle),
  );

  return (
    <>
      <PageBar title="Sessions">
        <input
          placeholder="Search sessions"
          value={query}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
          }}
        />
        <button
          class="p"
          onClick={() => {
            navigate("sessions", "new");
          }}
        >
          New session
        </button>
      </PageBar>
      {shown.map((activity) => (
        <SessionCard
          key={activity.id}
          activity={activity}
          snapshot={snapshot}
          open={openId === activity.id}
          onToggle={() => {
            setOpenId(openId === activity.id ? null : activity.id);
          }}
        />
      ))}
      {shown.length === 0 ? (
        <div class="card mute">No sessions yet. Choose New session to add one.</div>
      ) : null}
    </>
  );
}
