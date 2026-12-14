import { useState } from "preact/hooks";
import type { Activity, Snapshot } from "../../../src/shared/types";
import { SelectField, TeamChecklist, TextField } from "../../components/form";
import { Card } from "../../components/ui";
import { client } from "../../lib/client";
import { today } from "../../lib/format";
import { useAction } from "../../lib/hooks";
import { reloadData } from "../../state/data";
import { navigate } from "../../state/route";

const ACTIVITY_TYPES = [
  "Event",
  "Mentoring",
  "Volunteering",
  "Meeting",
  "Published resource",
  "Industry connection",
  "Support evidence",
  "Donation",
  "Event assistance",
].map((t) => ({ value: t, label: t }));

interface Props {
  snapshot: Snapshot;
  /** The session being edited, or null to create a new one. */
  existing: Activity | null;
}

export function SessionForm({ snapshot, existing }: Props) {
  const [name, setName] = useState(existing?.name ?? "");
  const [type, setType] = useState(existing?.type ?? "Event");
  const [date, setDate] = useState(existing?.date ?? today());
  const [people, setPeople] = useState(String(existing?.people_reached ?? 0));
  const [teamsHelped, setTeamsHelped] = useState(String(existing?.other_teams_helped ?? 0));
  const [teamIds, setTeamIds] = useState(existing?.team_ids ?? snapshot.teams.map((t) => t.id));
  const { run, busy } = useAction();

  const save = async () => {
    const body = {
      name,
      type,
      date,
      people_reached: Number(people) || 0,
      other_teams_helped: Number(teamsHelped) || 0,
      team_ids: teamIds,
    };
    const saved = await run(async () => {
      if (existing) await client.updateActivity(existing.id, body);
      else await client.createActivity(body);
      await reloadData();
    }, "Saved");
    if (saved) navigate("sessions");
  };

  return (
    <Card narrow>
      <h2>{existing ? "Edit session" : "New session"}</h2>
      <TextField label="Activity name" maxLength={120} value={name} onChange={setName} />
      <div class="grid">
        <SelectField label="Type" value={type} options={ACTIVITY_TYPES} onChange={setType} />
        <TextField label="Date" type="date" value={date} onChange={setDate} />
      </div>
      <div class="grid">
        <TextField
          label="People reached"
          type="number"
          min={0}
          value={people}
          onChange={setPeople}
        />
        <TextField
          label="Other teams helped"
          type="number"
          min={0}
          value={teamsHelped}
          onChange={setTeamsHelped}
        />
      </div>
      <TeamChecklist
        label="Teams that were part of it"
        teams={snapshot.teams}
        selected={teamIds}
        onChange={setTeamIds}
      />
      <button class="p" disabled={busy} onClick={() => void save()}>
        {existing ? "Save changes" : "Create session"}
      </button>{" "}
      <button
        class="s"
        onClick={() => {
          navigate("sessions");
        }}
      >
        Cancel
      </button>
    </Card>
  );
}
