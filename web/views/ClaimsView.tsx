import { useMemo, useState } from "preact/hooks";
import type { Status } from "../../src/shared/constants";
import type { Activity, HourEntry, Snapshot } from "../../src/shared/types";
import { type Column, DataTable } from "../components/DataTable";
import { Dialog } from "../components/Dialog";
import { SelectField } from "../components/form";
import { Card, Empty, Muted, PageBar } from "../components/ui";
import { client } from "../lib/client";
import { formatHours, teamLabels } from "../lib/format";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isMentor } from "../state/session";

interface Claim {
  activity: Activity;
  entry: HourEntry;
}

function ReviewDialog({
  claim,
  snapshot,
  onClose,
}: {
  claim: Claim;
  snapshot: Snapshot;
  onClose: () => void;
}) {
  // 0 means "leave it with the member it was sent for" (or match by name, for older claims)
  const [studentId, setStudentId] = useState(0);
  const { run, busy } = useAction();
  const { activity, entry } = claim;

  const review = async (status: Status) => {
    const done = await run(
      async () => {
        await client.reviewHours(entry.id, status, studentId || undefined);
        await reloadData();
      },
      status === "approved" ? "Claim approved" : "Claim rejected",
    );
    if (done) onClose();
  };

  return (
    <Dialog
      title={`Claim from ${entry.submitted_name}`}
      onClose={onClose}
      footer={
        <>
          <button class="d spread" disabled={busy} onClick={() => void review("rejected")}>
            Reject
          </button>
          <button class="p" disabled={busy} onClick={() => void review("approved")}>
            Approve
          </button>
        </>
      }
    >
      <p>
        <b>{formatHours(entry.minutes)} h</b> &middot; {activity.name}
        <br />
        <Muted>
          {activity.date} &middot; {teamLabels(snapshot.teams, entry.team_ids)}
        </Muted>
      </p>
      {entry.note ? <p>&ldquo;{entry.note}&rdquo;</p> : null}
      <SelectField
        label="Count the hours for"
        value={studentId}
        onChange={setStudentId}
        options={[
          { value: 0, label: entry.student_name ?? "Match by name" },
          ...snapshot.students.map((s) => ({ value: s.id, label: s.name })),
        ]}
      />
    </Dialog>
  );
}

export function ClaimsView() {
  const snapshot = snapshotSignal.value;
  const [reviewing, setReviewing] = useState<Claim | null>(null);
  const { run, busy } = useAction();

  const pending = useMemo<Claim[]>(
    () =>
      (snapshot?.activities ?? []).flatMap((activity) =>
        activity.entries
          .filter((e) => e.status === "pending")
          .map((entry) => ({ activity, entry })),
      ),
    [snapshot],
  );
  const columns = useMemo<Column<Claim>[]>(
    () => [
      {
        id: "who",
        header: "Member",
        sortBy: (c) => c.entry.submitted_name,
        cell: (c) => <b>{c.entry.submitted_name}</b>,
      },
      {
        id: "hours",
        header: "Hours",
        priority: 2,
        minWidth: 90,
        sortBy: (c) => c.entry.minutes,
        cell: (c) => `${formatHours(c.entry.minutes)} h`,
      },
      {
        id: "session",
        header: "Session",
        priority: 2,
        minWidth: 160,
        sortBy: (c) => c.activity.name,
        cell: (c) => c.activity.name,
      },
      {
        id: "date",
        header: "Date",
        priority: 3,
        minWidth: 110,
        sortBy: (c) => c.activity.date,
        cell: (c) => c.activity.date,
      },
      {
        id: "teams",
        header: "Teams",
        priority: 4,
        minWidth: 150,
        cell: (c) => teamLabels(snapshot?.teams ?? [], c.entry.team_ids),
      },
      {
        id: "note",
        header: "Note",
        priority: 5,
        minWidth: 180,
        cell: (c) => c.entry.note ?? <Muted>-</Muted>,
      },
    ],
    [snapshot],
  );
  if (!snapshot) return null;

  const quickApprove = (claim: Claim) =>
    run(async () => {
      await client.reviewHours(claim.entry.id, "approved");
      await reloadData();
    }, "Claim approved");

  return (
    <>
      <PageBar title="Hour claims" />
      <Card>
        <DataTable
          label="Hour claims waiting for review"
          rows={pending}
          columns={columns}
          rowKey={(c) => c.entry.id}
          initialSort={{ column: "date", dir: "asc" }}
          empty="No claims waiting."
          actions={
            isMentor.value
              ? [
                  {
                    label: (c) => `Approve ${c.entry.submitted_name}`,
                    icon: "check",
                    disabled: busy,
                    onClick: (c) => void quickApprove(c),
                  },
                  {
                    label: (c) => `Review ${c.entry.submitted_name}`,
                    icon: "edit",
                    onClick: setReviewing,
                  },
                ]
              : []
          }
        />
        {!isMentor.value && pending.length > 0 ? (
          <Empty>Only a mentor can approve or reject.</Empty>
        ) : null}
      </Card>
      {reviewing ? (
        <ReviewDialog
          key={reviewing.entry.id}
          claim={reviewing}
          snapshot={snapshot}
          onClose={() => {
            setReviewing(null);
          }}
        />
      ) : null}
    </>
  );
}
