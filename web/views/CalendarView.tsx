import { useState } from "preact/hooks";
import type { Snapshot } from "../../src/shared/types";
import { TextField } from "../components/form";
import { Actions, Card, Empty, Muted, PageBar, Row } from "../components/ui";
import { buildMonth, MONTH_NAMES, shiftMonth, WEEKDAYS } from "../lib/calendar";
import { client } from "../lib/client";
import { today } from "../lib/format";
import { useAction } from "../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../state/data";

const MAX_CHIPS = 3;

function DayPanel({ day, snapshot }: { day: string; snapshot: Snapshot }) {
  const [title, setTitle] = useState("");
  const [place, setPlace] = useState("");
  const { run, busy } = useAction();

  const events = snapshot.calendar.filter((e) => e.event_date === day);
  const sessions = snapshot.activities.filter((a) => a.date === day);

  const add = async () => {
    const added = await run(async () => {
      await client.addPlannerItem("calendar", { title, event_date: day, place });
      await reloadData();
    });
    if (added) {
      setTitle("");
      setPlace("");
    }
  };

  const remove = (id: number) =>
    run(async () => {
      await client.deletePlannerItem("calendar", id);
      await reloadData();
    });

  return (
    <Card>
      <h2>{day}</h2>
      {events.map((event) => (
        <Row key={event.id}>
          <span>
            <b>{event.title}</b> <Muted>{event.place ?? ""}</Muted>
          </span>
          <button class="d" disabled={busy} onClick={() => void remove(event.id)}>
            Delete
          </button>
        </Row>
      ))}
      {events.length === 0 ? <Empty>No events.</Empty> : null}
      {sessions.map((a) => (
        <Row key={a.id}>
          <span>Session: {a.name}</span>
        </Row>
      ))}
      <div class="grid" style={{ marginTop: "10px" }}>
        <TextField label="Event title" maxLength={120} value={title} onChange={setTitle} />
        <TextField label="Place" maxLength={200} value={place} onChange={setPlace} />
      </div>
      <button class="p" disabled={busy} onClick={() => void add()}>
        Add event
      </button>
    </Card>
  );
}

export function CalendarView() {
  const snapshot = snapshotSignal.value;
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selected, setSelected] = useState<string | null>(null);
  if (!snapshot) return null;

  const { leadingBlanks, days } = buildMonth(year, month);
  const todayIso = today();

  const move = (by: number) => {
    const next = shiftMonth(year, month, by);
    setYear(next.year);
    setMonth(next.month);
    setSelected(null);
  };
  const jumpToToday = () => {
    const t = new Date();
    setYear(t.getFullYear());
    setMonth(t.getMonth());
    setSelected(today(t));
  };

  return (
    <>
      <PageBar title="Calendar" />
      <Card>
        <Actions>
          <button class="s" onClick={jumpToToday}>
            Today
          </button>
          <button
            class="s"
            aria-label="Previous month"
            onClick={() => {
              move(-1);
            }}
          >
            &lsaquo;
          </button>
          <button
            class="s"
            aria-label="Next month"
            onClick={() => {
              move(1);
            }}
          >
            &rsaquo;
          </button>
          <h2 style={{ margin: "0 0 0 8px" }}>
            {MONTH_NAMES[month]} {year}
          </h2>
        </Actions>
        <div class="cg">
          {WEEKDAYS.map((d) => (
            <div class="ch" key={d}>
              {d}
            </div>
          ))}
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div class="cd off" key={`blank-${String(i)}`} />
          ))}
          {days.map((day) => {
            const chips = [
              ...snapshot.calendar
                .filter((e) => e.event_date === day)
                .map((e) => ({ key: `e${String(e.id)}`, text: e.title, session: false })),
              ...snapshot.activities
                .filter((a) => a.date === day)
                .map((a) => ({ key: `a${String(a.id)}`, text: a.name, session: true })),
            ];
            return (
              <div
                key={day}
                class={`cd${day === todayIso ? " td" : ""}${day === selected ? " sel" : ""}`}
                onClick={() => {
                  setSelected(day);
                }}
              >
                <span class="dn">{Number(day.slice(8))}</span>
                {chips.slice(0, MAX_CHIPS).map((chip) => (
                  <div key={chip.key} class={`ce${chip.session ? " ss" : ""}`}>
                    {chip.text}
                  </div>
                ))}
                {chips.length > MAX_CHIPS ? (
                  <div class="mute">+{chips.length - MAX_CHIPS} more</div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>
      {selected ? (
        <DayPanel day={selected} snapshot={snapshot} />
      ) : (
        <Empty>Click a day to see or add events. Blue is an event, red is a logged session.</Empty>
      )}
    </>
  );
}
