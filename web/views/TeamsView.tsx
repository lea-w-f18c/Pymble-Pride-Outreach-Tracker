import { useState } from "preact/hooks";
import { PROGRAMS, type Program } from "../../src/shared/constants";
import type { HelpedTeam, Team } from "../../src/shared/types";
import { type Column, DataTable } from "../components/DataTable";
import { Dialog } from "../components/Dialog";
import { TextField } from "../components/form";
import { Actions, Card, Empty, Muted, PageBar, Tag } from "../components/ui";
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

function PlaceDialog({ team, onClose }: { team: HelpedTeam; onClose: () => void }) {
  const [place, setPlace] = useState(team.location_text ?? "");
  const { run, busy } = useAction();

  const save = async () => {
    const saved = await run(async () => {
      await client.setHelpedTeamPlace(team.id, place);
      await reloadData();
    }, "Place saved");
    if (saved) onClose();
  };

  return (
    <Dialog
      title={`${team.program} #${team.number} ${team.name}`}
      onClose={onClose}
      footer={
        <button class="p" disabled={busy} onClick={() => void save()}>
          Save place
        </button>
      }
    >
      <TextField
        label="City, state, country"
        value={place}
        onChange={setPlace}
        onEnter={() => void save()}
      />
      <p class="mute">{team.lat !== null ? "On the map now." : "Not on the map yet."}</p>
    </Dialog>
  );
}

const programTag = (team: { program: string }) => <Tag>{team.program}</Tag>;

const OUR_COLUMNS: Column<Team>[] = [
  { id: "program", header: "Program", minWidth: 90, sortBy: (t) => t.program, cell: programTag },
  {
    id: "number",
    header: "Number",
    priority: 2,
    minWidth: 90,
    sortBy: (t) => Number(t.number),
    cell: (t) => `#${t.number}`,
  },
  { id: "name", header: "Name", sortBy: (t) => t.name, cell: (t) => <b>{t.name}</b> },
];

export function TeamsView() {
  const snapshot = snapshotSignal.value;
  const [placing, setPlacing] = useState<HelpedTeam | null>(null);
  const { run, busy } = useAction();
  if (!snapshot) return null;

  const removeOurs = async (team: Team) => {
    if (!confirm(`Remove ${team.name}?`)) return;
    await run(async () => {
      await client.deleteTeam(team.id);
      await reloadData();
    }, "Team removed");
  };

  const removeHelped = async (team: HelpedTeam) => {
    if (!confirm(`Remove ${team.name}?`)) return;
    await run(async () => {
      await client.deleteHelpedTeam(team.id);
      await reloadData();
    }, "Team removed");
  };

  const helpedColumns: Column<HelpedTeam>[] = [
    { id: "program", header: "Program", minWidth: 90, sortBy: (t) => t.program, cell: programTag },
    {
      id: "number",
      header: "Number",
      priority: 2,
      minWidth: 90,
      sortBy: (t) => Number(t.number),
      cell: (t) => `#${t.number}`,
    },
    { id: "name", header: "Name", sortBy: (t) => t.name, cell: (t) => <b>{t.name}</b> },
    {
      id: "place",
      header: "Place",
      priority: 3,
      minWidth: 170,
      sortBy: (t) => t.location_text,
      cell: (t) => t.location_text ?? <Muted>-</Muted>,
    },
    {
      id: "map",
      header: "On the map",
      priority: 4,
      minWidth: 120,
      sortBy: (t) => (t.lat !== null ? 1 : 0),
      cell: (t) => (t.lat !== null ? "Yes" : <Muted>Not placed</Muted>),
    },
  ];

  return (
    <>
      <PageBar title="Teams" />
      <Card>
        <h2>Our teams</h2>
        <DataTable
          label="Our teams"
          rows={snapshot.teams}
          columns={OUR_COLUMNS}
          rowKey={(t) => t.id}
          empty="No teams yet."
          actions={
            isMentor.value
              ? [
                  {
                    label: (t) => `Remove ${t.name}`,
                    icon: "trash",
                    tone: "danger",
                    disabled: busy,
                    onClick: (t) => void removeOurs(t),
                  },
                ]
              : []
          }
        />
        {isMentor.value ? <AddOurTeam /> : <Empty>Only a mentor can change this list.</Empty>}
      </Card>
      <Card>
        <h2>Teams we have helped</h2>
        <p class="mute">Add a place and the team appears on the Map.</p>
        <DataTable
          label="Teams we have helped"
          rows={snapshot.helped_teams}
          columns={helpedColumns}
          rowKey={(t) => t.id}
          empty="None yet."
          actions={
            isMentor.value
              ? [
                  {
                    label: (t) => `Set the place for ${t.name}`,
                    icon: "map",
                    onClick: setPlacing,
                  },
                  {
                    label: (t) => `Remove ${t.name}`,
                    icon: "trash",
                    tone: "danger",
                    disabled: busy,
                    onClick: (t) => void removeHelped(t),
                  },
                ]
              : []
          }
        />
        {isMentor.value ? <AddHelpedTeam /> : null}
      </Card>
      {placing ? (
        <PlaceDialog
          key={placing.id}
          team={placing}
          onClose={() => {
            setPlacing(null);
          }}
        />
      ) : null}
    </>
  );
}
