import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { Card, PageBar } from "../components/ui";

interface Topic {
  title: string;
  body: ComponentChildren;
}

const TOPICS: readonly Topic[] = [
  {
    title: "Logging my hours",
    body: (
      <p>
        Open <b>Log my hours</b>, choose the activity from the list, type your name, say how long
        you spent and tick every team it counts for. You can tick more than one team. A mentor
        checks it before it counts.
      </p>
    ),
  },
  {
    title: "My hours",
    body: (
      <p>
        Entries you send are remembered by this browser. Under <b>My hours</b> you can change or
        delete them. A changed entry goes back to the mentor for approval. If you use a different
        device or clear your browser data, you will not see them there, but the mentor still has
        them.
      </p>
    ),
  },
  {
    title: "Sessions and approvals",
    body: (
      <p>
        The Impact team adds a session with its name, type, date, people reached, other teams helped
        and the teams it counts for. Tap a session to see each student&rsquo;s hours. Mentors
        approve or reject sessions and student hours. Only approved ones count.
      </p>
    ),
  },
  {
    title: "Team ranking",
    body: (
      <p>
        The Summary page ranks teams by approved hours, then sessions, then people reached, then
        teams helped. Choose Details on a team to see the sessions behind its numbers. Hours shared
        with several teams count for each team but only once overall.
      </p>
    ),
  },
  {
    title: "Evidence",
    body: (
      <p>
        In <b>Projects</b>, upload photos, PDFs, Word files or text to a project. Pick several files
        at once if you like. The list at the top shows every file and the project it belongs to.
        Photos are shrunk automatically; other files can be up to about 1.4 MB.
      </p>
    ),
  },
  {
    title: "Calendar and workshop",
    body: (
      <p>
        Click a day in the calendar to add an event. Logged sessions show on their dates.{" "}
        <b>Workshop</b> keeps tasks with owners and due dates, and the 3D printing queue.
      </p>
    ),
  },
  {
    title: "Your data",
    body: (
      <p>
        Everything is saved in your team&rsquo;s database, so it stays when you refresh and is
        shared by everyone using the app. Do not enter real student details until your school has
        approved where they may be stored.
      </p>
    ),
  },
];

export function HelpView() {
  const [selected, setSelected] = useState(0);
  const topic = TOPICS[selected] ?? TOPICS[0];
  if (!topic) return null;

  return (
    <>
      <PageBar title="Help" />
      <div class="grid" style={{ gridTemplateColumns: "1fr 3fr", alignItems: "start" }}>
        <Card class="flush">
          {TOPICS.map((t, i) => (
            <button
              key={t.title}
              class={`s help-topic${i === selected ? " on" : ""}`}
              onClick={() => {
                setSelected(i);
              }}
            >
              {t.title}
            </button>
          ))}
        </Card>
        <Card class="flush">
          <h2>{topic.title}</h2>
          {topic.body}
        </Card>
      </div>
    </>
  );
}
