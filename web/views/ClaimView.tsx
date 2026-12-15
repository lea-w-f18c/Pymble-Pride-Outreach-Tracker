import { useState } from "preact/hooks";
import { ActivitySelect, DurationPicker, TeamChecklist, TextField } from "../components/form";
import { StudentPicker } from "../components/StudentPicker";
import { Card } from "../components/ui";
import { client } from "../lib/client";
import { useAction } from "../lib/hooks";
import { rememberClaim } from "../lib/myClaims";
import { publicActivities, publicStudents, publicTeams } from "../state/data";
import { isStudent } from "../state/session";
import { flash } from "../state/toast";

/** Log hours for a registered member. The name is picked from the roster a mentor keeps. */
export function ClaimView() {
  const [activityId, setActivityId] = useState<number | null>(null);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [teamIds, setTeamIds] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const { run, busy } = useAction();

  // A student's account is tied to one member, so there is no name to pick.
  const self = isStudent.value ? (publicStudents.value[0] ?? null) : null;
  const chosenActivity = activityId ?? publicActivities.value[0]?.id ?? null;

  const send = () =>
    run(async () => {
      if (minutes === 0) {
        flash("Enter how long you spent.", true);
        return;
      }
      if (chosenActivity === null) {
        flash("Choose an activity.", true);
        return;
      }
      if (!isStudent.value && studentId === null) {
        flash("Pick your name from the list.", true);
        return;
      }
      const sent = await client.submitHours({
        activity_id: chosenActivity,
        ...(studentId === null ? {} : { student_id: studentId }),
        hours: minutes / 60,
        team_ids: teamIds,
        note,
      });
      rememberClaim({ id: sent.id, key: sent.key });
      flash("Sent. A mentor will check it. You can see it under My hours.");
      setStudentId(null);
      setMinutes(0);
      setTeamIds([]);
      setNote("");
    });

  return (
    <Card>
      <h2>Log my hours</h2>
      <p class="mute">
        Choose the activity, say how long you spent and which team or teams it counts for. A mentor
        checks it before it counts. You can review and change your entries under My hours.
      </p>
      <ActivitySelect
        activities={publicActivities.value}
        value={chosenActivity}
        onChange={setActivityId}
      />
      {isStudent.value ? (
        <p>
          Logging hours as <b>{self?.name ?? "your account"}</b>
        </p>
      ) : (
        <StudentPicker
          label="Your name"
          students={publicStudents.value}
          value={studentId}
          onChange={setStudentId}
        />
      )}
      <DurationPicker minutes={minutes} onChange={setMinutes} />
      <TeamChecklist
        label="Teams (tick every team it counts for)"
        teams={publicTeams.value}
        selected={teamIds}
        onChange={setTeamIds}
      />
      <TextField label="Note (optional)" maxLength={200} value={note} onChange={setNote} />
      <button class="p" disabled={busy} onClick={() => void send()}>
        Send for approval
      </button>
    </Card>
  );
}
