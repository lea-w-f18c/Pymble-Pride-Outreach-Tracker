import { useState } from "preact/hooks";
import type { OwnEntry } from "../../src/shared/types";
import { ActivitySelect, DurationPicker, TeamChecklist, TextField } from "../components/form";
import { Actions, Card, Empty, Muted, PageBar, Row, StatusTag } from "../components/ui";
import { client } from "../lib/client";
import { formatHours, teamLabels } from "../lib/format";
import { useAction, useLoad } from "../lib/hooks";
import { keyForClaim, loadClaimKeys, saveClaimKeys } from "../lib/myClaims";
import { publicActivities, publicTeams } from "../state/data";
import { flash } from "../state/toast";

/** Fetches this device's claims and forgets the keys of any that no longer exist. */
async function loadOwnClaims(): Promise<OwnEntry[]> {
  const keys = loadClaimKeys();
  if (keys.length === 0) return [];
  const entries = await client.ownEntries(keys);
  saveClaimKeys(keys.filter((k) => entries.some((e) => e.id === k.id)));
  return entries;
}

function EditClaim({ entry, onDone }: { entry: OwnEntry; onDone: (changed: boolean) => void }) {
  const [activityId, setActivityId] = useState(entry.activity_id);
  const [minutes, setMinutes] = useState(entry.minutes);
  const [teamIds, setTeamIds] = useState(entry.team_ids);
  const [note, setNote] = useState(entry.note ?? "");
  const { run, busy } = useAction();

  const save = async () => {
    if (minutes === 0) {
      flash("Enter how long you spent.", true);
      return;
    }
    const saved = await run(async () => {
      await client.editOwnHours(entry.id, {
        key: keyForClaim(entry.id) ?? "",
        activity_id: activityId,
        hours: minutes / 60,
        team_ids: teamIds,
        note,
      });
    }, "Saved. A mentor will check it again.");
    if (saved) onDone(true);
  };

  return (
    <Row>
      <div style={{ width: "100%" }}>
        <ActivitySelect
          activities={publicActivities.value}
          value={activityId}
          onChange={setActivityId}
        />
        <DurationPicker minutes={minutes} onChange={setMinutes} />
        <TeamChecklist
          label="Teams"
          teams={publicTeams.value}
          selected={teamIds}
          onChange={setTeamIds}
        />
        <TextField label="Note" maxLength={200} value={note} onChange={setNote} />
        <button class="p" disabled={busy} onClick={() => void save()}>
          Save changes
        </button>{" "}
        <button
          class="s"
          onClick={() => {
            onDone(false);
          }}
        >
          Cancel
        </button>
      </div>
    </Row>
  );
}

function ClaimRow({
  entry,
  onEdit,
  onDeleted,
}: {
  entry: OwnEntry;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const { run, busy } = useAction();

  const withdraw = async () => {
    if (!confirm("Delete this entry?")) return;
    const done = await run(async () => {
      await client.withdrawOwnHours(entry.id, keyForClaim(entry.id) ?? "");
    });
    if (done) onDeleted();
  };

  return (
    <Row>
      <span>
        <b>{entry.activity_name}</b> <Muted>{entry.activity_date}</Muted>
        <br />
        {formatHours(entry.minutes)} h &middot; {teamLabels(publicTeams.value, entry.team_ids)}{" "}
        <StatusTag status={entry.status} />
        {entry.note ? (
          <>
            <br />
            <Muted>{entry.note}</Muted>
          </>
        ) : null}
      </span>
      <Actions>
        <button class="s" onClick={onEdit}>
          Edit
        </button>
        <button class="d" disabled={busy} onClick={() => void withdraw()}>
          Delete
        </button>
      </Actions>
    </Row>
  );
}

export function MyHoursView() {
  const { state, reload } = useLoad(loadOwnClaims);
  const [editing, setEditing] = useState<number | null>(null);

  if (state.status === "loading") return <p class="mute">Loading...</p>;
  const entries = state.status === "ready" ? state.data : [];

  return (
    <>
      <PageBar title="My hours" />
      <p class="mute">
        Entries sent from this device. Changing an entry sends it back for approval.
      </p>
      <Card>
        {entries.map((entry) =>
          entry.id === editing ? (
            <EditClaim
              key={entry.id}
              entry={entry}
              onDone={(changed) => {
                setEditing(null);
                if (changed) void reload();
              }}
            />
          ) : (
            <ClaimRow
              key={entry.id}
              entry={entry}
              onEdit={() => {
                setEditing(entry.id);
              }}
              onDeleted={() => void reload()}
            />
          ),
        )}
        {entries.length === 0 ? (
          <Empty>Nothing yet. Entries you send from this device appear here.</Empty>
        ) : null}
      </Card>
    </>
  );
}
