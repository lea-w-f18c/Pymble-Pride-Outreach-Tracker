import { useState } from "preact/hooks";
import { Actions, Card, Empty, PageBar, Row } from "../components/ui";
import { client } from "../lib/client";
import { studentTotals } from "../lib/derive";
import { formatHours } from "../lib/format";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isMentor } from "../state/session";

export function StudentsView() {
  const snapshot = snapshotSignal.value;
  const [name, setName] = useState("");
  const { run, busy } = useAction();
  if (!snapshot) return null;

  const totals = studentTotals(snapshot.activities);

  const add = async () => {
    const added = await run(async () => {
      await client.addStudent(name);
      await reloadData();
    });
    if (added) setName("");
  };

  const remove = async (id: number) => {
    if (!confirm("Remove this student and delete all of their hours?")) return;
    await run(async () => {
      await client.deleteStudent(id);
      await reloadData();
    });
  };

  return (
    <>
      <PageBar title="Students" />
      {isMentor.value ? (
        <Card>
          <h2>Add a student</h2>
          <Actions>
            <input
              placeholder="Full name"
              maxLength={80}
              style={{ minWidth: "220px" }}
              value={name}
              onInput={(e) => {
                setName(e.currentTarget.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void add();
              }}
            />
            <button class="p" disabled={busy} onClick={() => void add()}>
              Add
            </button>
          </Actions>
        </Card>
      ) : (
        <Empty>Only a mentor can add or remove students.</Empty>
      )}
      <Card>
        {snapshot.students.map((student) => {
          const total = totals.get(student.id) ?? { minutes: 0, entries: 0 };
          return (
            <Row key={student.id}>
              <span>
                <b>{student.name}</b>
              </span>
              <Actions>
                {formatHours(total.minutes)} h &middot; {total.entries} entries
                {isMentor.value ? (
                  <button class="d" disabled={busy} onClick={() => void remove(student.id)}>
                    Remove
                  </button>
                ) : null}
              </Actions>
            </Row>
          );
        })}
        {snapshot.students.length === 0 ? (
          <Empty>
            No students yet. They appear when a mentor approves a student&rsquo;s hours.
          </Empty>
        ) : null}
      </Card>
    </>
  );
}
