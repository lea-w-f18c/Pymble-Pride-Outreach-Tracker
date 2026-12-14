import { Card, Empty, Muted, PageBar, Row, StatTiles } from "../components/ui";
import { client } from "../lib/client";
import { formatHours, formatNumber, today } from "../lib/format";
import { useLoad } from "../lib/hooks";
import { snapshot as snapshotSignal } from "../state/data";

export function QuickStatsView() {
  const snapshot = snapshotSignal.value;
  const { state } = useLoad(() => client.stats());
  if (!snapshot || state.status === "loading") return <p class="mute">Loading...</p>;
  if (state.status === "error") return null;

  const { totals, top_students: topStudents } = state.data;
  const nextEvent = snapshot.calendar.find((e) => e.event_date >= today());
  const openTasks = snapshot.tasks.filter((t) => t.status !== "Done").length;
  const evidenceCount = snapshot.activities.reduce((sum, a) => sum + a.evidence.length, 0);
  const contributors = topStudents.filter((s) => s.hours > 0).slice(0, 5);

  return (
    <>
      <PageBar title="Quick stats" />
      <StatTiles
        items={[
          { value: formatHours(totals.hours * 60), label: "hours of outreach" },
          { value: formatNumber(totals.activities), label: "approved sessions" },
          { value: formatNumber(totals.people_reached), label: "people reached" },
          { value: formatNumber(totals.teams_helped), label: "teams reached" },
          {
            value: formatNumber(totals.pending_activities + totals.pending_hours),
            label: "waiting for approval",
          },
          { value: formatNumber(totals.students), label: "students" },
          { value: String(evidenceCount), label: "evidence items" },
          { value: String(openTasks), label: "open tasks" },
        ]}
      />
      <Card>
        <h2>Top contributors</h2>
        {contributors.map((s) => (
          <Row key={s.student_id}>
            <span>{s.name}</span>
            <b>{formatHours(s.hours * 60)} h</b>
          </Row>
        ))}
        {contributors.length === 0 ? <Empty>No approved hours yet.</Empty> : null}
      </Card>
      <Card>
        <h2>Next event</h2>
        {nextEvent ? (
          <>
            <b>{nextEvent.title}</b>{" "}
            <Muted>
              {nextEvent.event_date}
              {nextEvent.place ? ` · ${nextEvent.place}` : ""}
            </Muted>
          </>
        ) : (
          <Empty>Nothing scheduled.</Empty>
        )}
      </Card>
    </>
  );
}
