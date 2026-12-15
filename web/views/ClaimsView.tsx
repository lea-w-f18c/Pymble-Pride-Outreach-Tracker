import { useState } from "preact/hooks";
import type { Status } from "../../src/shared/constants";
import type { Activity, HourEntry, Snapshot } from "../../src/shared/types";
import { Select } from "../components/form";
import { Actions, Card, Empty, Muted, PageBar, Row } from "../components/ui";
import { client } from "../lib/client";
import { formatHours, teamLabels } from "../lib/format";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isMentor } from "../state/session";

function ClaimRow({
  activity,
  entry,
  snapshot,
}: {
  activity: Activity;
  entry: HourEntry;
  snapshot: Snapshot;
}) {
  // 0 means "leave it with the member it was sent for" (or match by name, for older claims)
  const [studentId, setStudentId] = useState(0);
  const { run, busy } = useAction();

  const review = (status: Status) =>
    run(async () => {
      await client.reviewHours(entry.id, status, studentId || undefined);
      await reloadData();
    });

  return (
    <Row>
      <span>
        <b>{entry.submitted_name}</b> &middot; {formatHours(entry.minutes)} h
        <br />
        <Muted>
          {activity.name} &middot; {activity.date} &middot;{" "}
          {teamLabels(snapshot.teams, entry.team_ids)}
          {entry.note ? ` · ${entry.note}` : ""}
        </Muted>
      </span>
      {isMentor.value ? (
        <Actions>
          <Select
            value={studentId}
            onChange={setStudentId}
            options={[
              { value: 0, label: entry.student_name ?? "Match by name" },
              ...snapshot.students.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
          <button class="p" disabled={busy} onClick={() => void review("approved")}>
            Approve
          </button>
          <button class="d" disabled={busy} onClick={() => void review("rejected")}>
            Reject
          </button>
        </Actions>
      ) : null}
    </Row>
  );
}

export function ClaimsView() {
  const snapshot = snapshotSignal.value;
  if (!snapshot) return null;

  const pending = snapshot.activities.flatMap((activity) =>
    activity.entries.filter((e) => e.status === "pending").map((entry) => ({ activity, entry })),
  );

  return (
    <>
      <PageBar title="Hour claims" />
      <Card>
        {pending.map(({ activity, entry }) => (
          <ClaimRow key={entry.id} activity={activity} entry={entry} snapshot={snapshot} />
        ))}
        {pending.length === 0 ? <Empty>No claims waiting.</Empty> : null}
        {!isMentor.value && pending.length > 0 ? (
          <Empty>Only a mentor can approve or reject.</Empty>
        ) : null}
      </Card>
    </>
  );
}
