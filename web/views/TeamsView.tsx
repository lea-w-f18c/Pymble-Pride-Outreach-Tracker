import { useState } from "preact/hooks";
import { PROGRAMS, type Program } from "../../src/shared/constants";
import type { HelpedTeam } from "../../src/shared/types";
import { Actions, Card, Empty, Muted, PageBar, Row, Tag } from "../components/ui";
import { client } from "../lib/client";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isMentor } from "../state/session";
import { flash } from "../state/toast";

const PROGRAM_OPTIONS = PROGRAMS.map((p) => ({ value: p, label: p }));

/** Program + number + name inputs, shared by "our teams" and "teams we have helped". */
function TeamInputs({
  program,
  number,
  name,
  onProgram,
  onNumber,
  onName,
}: {
  program: Program;
  number: string;
  name: string;
  onProgram: (p: Program) => void;
  onNumber: (n: string) => void;
  onName: (n: string) => void;
}) {
  return (
    <>
      <select
        value={program}
        onChange={(e) => {
          onProgram(e.currentTarget.value as Program);
        }}
      >
        {PROGRAM_OPTIONS.map((o) => (
          <option key={o.value}>{o.value}</option>
        ))}
      </select>
      <input
        placeholder="Number"
        style={{ width: "100px" }}
        value={number}
        onInput={(e) => {
          onNumber(e.currentTarget.value);
        }}
      />
      <input
        placeholder="Name"
        value={name}
        onInput={(e) => {
          onName(e.currentTarget.value);
        }}
      />
    </>
  );
}

function AddOurTeam() {
  const [program, setProgram] = useState<Program>("FRC");
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const { run, busy } = useAction();

  const add = async () => {
    const added = await run(async () => {
      await client.addTeam({ program, number, name });
      await reloadData();
    });
    if (added) {
      setNumber("");
      setName("");
    }
  };

  return (
    <Actions spaced>
      <TeamInputs
        program={program}
        number={number}
        name={name}
        onProgram={setProgram}
        onNumber={setNumber}
        onName={setName}
      />
      <button class="p" disabled={busy} onClick={() => void add()}>
        Add our team
      </button>
    </Actions>
  );
}

function AddHelpedTeam() {
  const [program, setProgram] = useState<Program>("FRC");
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [place, setPlace] = useState("");
  const { run, busy } = useAction();

  const add = async () => {
    const placed = { value: false };
    const added = await run(async () => {
      const result = await client.addHelpedTeam({
        program,
        number,
        name,
        location_text: place,
      });
      placed.value = result.geocoded;
      await reloadData();
    });
    if (added) {
      if (placed.value) flash("Added and placed on the map");
      else if (place) flash("Added, but that place was not found. Try City, Country.", true);
      else flash("Added");
      setNumber("");
      setName("");
      setPlace("");
    }
  };

  return (
    <Actions spaced>
      <TeamInputs
        program={program}
        number={number}
        name={name}
        onProgram={setProgram}
        onNumber={setNumber}
        onName={setName}
      />
      <input
        placeholder="City, state, country"
        value={place}
        onInput={(e) => {
          setPlace(e.currentTarget.value);
        }}
      />
      <button class="p" disabled={busy} onClick={() => void add()}>
        Add team
      </button>
    </Actions>
  );
}

function HelpedTeamRow({ team }: { team: HelpedTeam }) {
  const [place, setPlace] = useState(team.location_text ?? "");
  const { run, busy } = useAction();

  const savePlace = () =>
    run(async () => {
      await client.setHelpedTeamPlace(team.id, place);
      await reloadData();
    }, "Place saved");

  const remove = async () => {
    if (!confirm("Remove this team?")) return;
    await run(async () => {
      await client.deleteHelpedTeam(team.id);
      await reloadData();
    });
  };

  return (
    <Row>
      <span>
        <Tag>{team.program}</Tag> #{team.number} <b>{team.name}</b>
        <br />
        <Muted>{team.lat !== null ? "On the map" : "Not placed"}</Muted>
      </span>
      {isMentor.value ? (
        <Actions>
          <input
            placeholder="City, state, country"
            value={place}
            onInput={(e) => {
              setPlace(e.currentTarget.value);
            }}
          />
          <button class="s" disabled={busy} onClick={() => void savePlace()}>
            Save place
          </button>
          <button class="d" disabled={busy} onClick={() => void remove()}>
            Remove
          </button>
        </Actions>
      ) : (
        <Muted>{team.location_text ?? ""}</Muted>
      )}
    </Row>
  );
}

export function TeamsView() {
  const snapshot = snapshotSignal.value;
  const { run, busy } = useAction();
  if (!snapshot) return null;

  const removeOurs = async (id: number) => {
    if (!confirm("Remove this team?")) return;
    await run(async () => {
      await client.deleteTeam(id);
      await reloadData();
    });
  };

  return (
    <>
      <PageBar title="Teams" />
      <Card>
        <h2>Our teams</h2>
        {snapshot.teams.map((team) => (
          <Row key={team.id}>
            <span>
              <Tag>{team.program}</Tag> #{team.number} <b>{team.name}</b>
            </span>
            {isMentor.value ? (
              <button class="d" disabled={busy} onClick={() => void removeOurs(team.id)}>
                Remove
              </button>
            ) : null}
          </Row>
        ))}
        {snapshot.teams.length === 0 ? <Empty>No teams yet.</Empty> : null}
        {isMentor.value ? <AddOurTeam /> : <Empty>Only a mentor can change this list.</Empty>}
      </Card>
      <Card>
        <h2>Teams we have helped</h2>
        <p class="mute">Add a place and the team appears on the Map.</p>
        {snapshot.helped_teams.map((team) => (
          <HelpedTeamRow key={team.id} team={team} />
        ))}
        {snapshot.helped_teams.length === 0 ? <Empty>None yet.</Empty> : null}
        {isMentor.value ? <AddHelpedTeam /> : null}
      </Card>
    </>
  );
}
