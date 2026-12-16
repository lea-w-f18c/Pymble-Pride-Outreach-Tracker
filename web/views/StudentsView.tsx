import { useMemo, useState } from "preact/hooks";
import type { Student } from "../../src/shared/types";
import { type Column, DataTable } from "../components/DataTable";
import { Actions, Card, Empty, PageBar } from "../components/ui";
import { client } from "../lib/client";
import { studentTotals } from "../lib/derive";
import { formatHours } from "../lib/format";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";
import { isMentor } from "../state/session";
import { flash } from "../state/toast";

export function StudentsView() {
  const snapshot = snapshotSignal.value;
  const [name, setName] = useState("");
  const { run, busy } = useAction();

  const totals = useMemo(() => studentTotals(snapshot?.activities ?? []), [snapshot]);
  const columns = useMemo<Column<Student>[]>(
    () => [
      { id: "name", header: "Name", sortBy: (s) => s.name, cell: (s) => <b>{s.name}</b> },
      {
        id: "hours",
        header: "Hours",
        priority: 2,
        minWidth: 90,
        sortBy: (s) => totals.get(s.id)?.minutes ?? 0,
        cell: (s) => `${formatHours(totals.get(s.id)?.minutes ?? 0)} h`,
      },
      {
        id: "entries",
        header: "Entries",
        priority: 3,
        minWidth: 90,
        sortBy: (s) => totals.get(s.id)?.entries ?? 0,
        cell: (s) => totals.get(s.id)?.entries ?? 0,
      },
    ],
    [totals],
  );
  if (!snapshot) return null;

  const add = async () => {
    const added = await run(async () => {
      await client.addStudent(name);
      await reloadData();
    });
    if (added) setName("");
  };

  const remove = async (student: Student) => {
    if (!confirm(`Remove ${student.name} and delete all of their hours?`)) return;
    const removed = await run(async () => {
      await client.deleteStudent(student.id);
      await reloadData();
    });
    if (removed) flash("Student removed");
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
              aria-label="Full name"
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
        <DataTable
          label="Students"
          rows={snapshot.students}
          columns={columns}
          rowKey={(s) => s.id}
          initialSort={{ column: "name", dir: "asc" }}
          empty="No students yet. They appear when a mentor approves a student's hours."
          actions={
            isMentor.value
              ? [
                  {
                    label: (s) => `Remove ${s.name}`,
                    icon: "trash",
                    tone: "danger",
                    disabled: busy,
                    onClick: (s) => void remove(s),
                  },
                ]
              : []
          }
        />
      </Card>
    </>
  );
}
