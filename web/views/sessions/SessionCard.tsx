import { useState } from "preact/hooks";
import type { Status } from "../../../src/shared/constants";
import type { Activity, Snapshot } from "../../../src/shared/types";
import { EvidenceButtons } from "../../components/EvidenceButtons";
import { Actions, Empty, Muted, Row, StatusTag, Tag } from "../../components/ui";
import { client } from "../../lib/client";
import { formatHours, formatNumber, teamLabels } from "../../lib/format";
import { useAction } from "../../lib/hooks";
import { reloadData } from "../../state/data";
import { navigate } from "../../state/route";
import { isMentor } from "../../state/session";

function SessionDetail({ activity, snapshot }: { activity: Activity; snapshot: Snapshot }) {
  const [comment, setComment] = useState(activity.comment ?? "");
  const { run, busy } = useAction();

  const review = (status: Status) =>
    run(async () => {
      await client.reviewActivity(activity.id, status, comment);
      await reloadData();
    });

  const remove = async () => {
    if (!confirm("Delete this session with its hours and evidence?")) return;
    await run(async () => {
      await client.deleteActivity(activity.id);
      await reloadData();
    });
  };

  return (
    <div class="sd">
      <h3>Hours by student</h3>
      {activity.entries.map((entry) => (
        <Row key={entry.id}>
          <span>
            <b>{entry.student_name ?? entry.submitted_name}</b>{" "}
            <Muted>{teamLabels(snapshot.teams, entry.team_ids)}</Muted>
          </span>
          <span>
            {formatHours(entry.minutes)} h <StatusTag status={entry.status} />
          </span>
        </Row>
      ))}
      {activity.entries.length === 0 ? <Empty>No hours submitted yet.</Empty> : null}

      {activity.evidence.length > 0 ? (
        <>
          <h3>Evidence</h3>
          {activity.evidence.map((item) => (
            <Row key={item.id}>
              <span>
                <Tag>{item.kind}</Tag> {item.title}
              </span>
              <EvidenceButtons item={item} />
            </Row>
          ))}
        </>
      ) : null}

      {activity.comment ? <p class="mute">Mentor comment: {activity.comment}</p> : null}

      <Actions spaced>
        <button
          class="s"
          onClick={() => {
            navigate("sessions", "edit", activity.id);
          }}
        >
          Edit
        </button>
        {isMentor.value ? (
          <>
            <input
              placeholder="Comment (optional)"
              value={comment}
              onInput={(e) => {
                setComment(e.currentTarget.value);
              }}
            />
            <button class="p" disabled={busy} onClick={() => void review("approved")}>
              Approve
            </button>
            <button class="s" disabled={busy} onClick={() => void review("rejected")}>
              Reject
            </button>
            <button class="d" disabled={busy} onClick={() => void remove()}>
              Delete
            </button>
          </>
        ) : null}
      </Actions>
    </div>
  );
}

interface CardProps {
  activity: Activity;
  snapshot: Snapshot;
  open: boolean;
  onToggle: () => void;
}

export function SessionCard({ activity, snapshot, open, onToggle }: CardProps) {
  return (
    <div class={`card sess ${open ? "open" : ""}`}>
      <div class="sh" onClick={onToggle}>
        <div>
          <b>{activity.name}</b> <Tag>{activity.type}</Tag> <StatusTag status={activity.status} />
        </div>
        <div class="mute">{activity.date}</div>
        <div class="facts">
          <span>
            <b>{formatNumber(activity.people_reached)}</b> people reached
          </span>
          <span>
            <b>{formatNumber(activity.other_teams_helped)}</b> teams reached
          </span>
          <span>
            <b>{formatHours(activity.approved_minutes)}</b> hours
            {activity.pending_entries > 0 ? ` (+${String(activity.pending_entries)} waiting)` : ""}
          </span>
        </div>
        <div class="chips">
          Counts for:{" "}
          {activity.team_ids.length > 0
            ? activity.team_ids.map((id) => <Tag key={id}>{teamLabels(snapshot.teams, [id])}</Tag>)
            : "no team"}
        </div>
      </div>
      {open ? <SessionDetail activity={activity} snapshot={snapshot} /> : null}
    </div>
  );
}
