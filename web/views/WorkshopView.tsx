import { useState } from "preact/hooks";
import { PRINT_STATUSES, TASK_STATUSES } from "../../src/shared/constants";
import type { PlannerKind } from "../../src/shared/types";
import { Select, TextField } from "../components/form";
import { Actions, Card, Empty, Muted, PageBar, Row } from "../components/ui";
import { client } from "../lib/client";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";

/** Status dropdown plus Delete, shared by task rows and print rows. */
function ItemActions<S extends string>({
  kind,
  id,
  status,
  statuses,
}: {
  kind: PlannerKind;
  id: number;
  status: S;
  statuses: readonly S[];
}) {
  const { run, busy } = useAction();
  return (
    <Actions>
      <Select
        value={status}
        options={statuses.map((s) => ({ value: s, label: s }))}
        onChange={(next) =>
          void run(async () => {
            await client.updatePlannerItem(kind, id, { status: next });
            await reloadData();
          })
        }
      />
      <button
        class="d"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await client.deletePlannerItem(kind, id);
            await reloadData();
          })
        }
      >
        Delete
      </button>
    </Actions>
  );
}

function TasksCard() {
  const snapshot = snapshotSignal.value;
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const { run, busy } = useAction();
  if (!snapshot) return null;

  const add = async () => {
    const added = await run(async () => {
      await client.addPlannerItem("tasks", { title, owner_name: owner, due_date: due });
      await reloadData();
    });
    if (added) {
      setTitle("");
      setOwner("");
      setDue("");
    }
  };

  return (
    <Card>
      <h2>Tasks</h2>
      {snapshot.tasks.map((task) => (
        <Row key={task.id}>
          <span>
            <b>{task.title}</b>
            <br />
            <Muted>
              {task.owner_name || "No owner"}
              {task.due_date ? ` · due ${task.due_date}` : ""}
            </Muted>
          </span>
          <ItemActions kind="tasks" id={task.id} status={task.status} statuses={TASK_STATUSES} />
        </Row>
      ))}
      {snapshot.tasks.length === 0 ? <Empty>No tasks yet.</Empty> : null}
      <div class="grid" style={{ marginTop: "10px" }}>
        <TextField label="Task" maxLength={120} value={title} onChange={setTitle} />
        <TextField
          label="Owner"
          maxLength={80}
          list="student-names"
          value={owner}
          onChange={setOwner}
        />
        <TextField label="Due" type="date" value={due} onChange={setDue} />
      </div>
      <datalist id="student-names">
        {snapshot.students.map((s) => (
          <option key={s.id} value={s.name} />
        ))}
      </datalist>
      <button class="p" disabled={busy} onClick={() => void add()}>
        Add task
      </button>
    </Card>
  );
}

function PrintsCard() {
  const snapshot = snapshotSignal.value;
  const [part, setPart] = useState("");
  const [material, setMaterial] = useState("");
  const [grams, setGrams] = useState("");
  const { run, busy } = useAction();
  if (!snapshot) return null;

  const add = async () => {
    const added = await run(async () => {
      await client.addPlannerItem("prints", { part, material, grams: Number(grams) || 0 });
      await reloadData();
    });
    if (added) {
      setPart("");
      setMaterial("");
      setGrams("");
    }
  };

  return (
    <Card>
      <h2>3D printing queue</h2>
      {snapshot.prints.map((job) => (
        <Row key={job.id}>
          <span>
            <b>{job.part}</b>
            <br />
            <Muted>
              {job.material ?? ""}
              {job.grams > 0 ? ` · ${String(job.grams)} g` : ""}
            </Muted>
          </span>
          <ItemActions kind="prints" id={job.id} status={job.status} statuses={PRINT_STATUSES} />
        </Row>
      ))}
      {snapshot.prints.length === 0 ? <Empty>Nothing queued.</Empty> : null}
      <div class="grid" style={{ marginTop: "10px" }}>
        <TextField label="Part" maxLength={120} value={part} onChange={setPart} />
        <TextField label="Material" maxLength={60} value={material} onChange={setMaterial} />
        <TextField label="Grams" type="number" min={0} value={grams} onChange={setGrams} />
      </div>
      <button class="p" disabled={busy} onClick={() => void add()}>
        Add to queue
      </button>
    </Card>
  );
}

export function WorkshopView() {
  return (
    <>
      <PageBar title="Workshop" />
      <TasksCard />
      <PrintsCard />
    </>
  );
}
