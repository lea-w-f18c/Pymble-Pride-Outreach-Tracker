import { useState } from "preact/hooks";
import { EvidenceButtons } from "../../components/EvidenceButtons";
import { PinButton } from "../../components/PinButton";
import { Card, Empty, Muted, PageBar, Row, Tag } from "../../components/ui";
import { client } from "../../lib/client";
import { activitySearchText } from "../../lib/derive";
import { formatHours, formatKilobytes } from "../../lib/format";
import { useAction } from "../../lib/hooks";
import { reloadData, snapshot as snapshotSignal } from "../../state/data";
import { ProjectCard } from "./ProjectCard";

export function ProjectsView() {
  const snapshot = snapshotSignal.value;
  const [query, setQuery] = useState("");
  const [groupName, setGroupName] = useState("");
  const { run, busy } = useAction();
  if (!snapshot) return null;

  const change = (action: () => Promise<unknown>) =>
    run(async () => {
      await action();
      await reloadData();
    });
  const addGroup = async () => {
    if (await change(() => client.addGroup(groupName))) setGroupName("");
  };

  const allEvidence = snapshot.activities.flatMap((activity) =>
    activity.evidence.map((item) => ({ activity, item })),
  );
  const needle = query.toLowerCase();
  const shown = snapshot.activities.filter(
    (a) => !needle || activitySearchText(a).includes(needle),
  );
  // Pinned sessions sit at the top; everything else is listed under its group.
  const pinned = shown.filter((a) => a.pinned);
  const rest = shown.filter((a) => !a.pinned);
  const loose = rest.filter((a) => a.group_id === null);
  const card = (activity: (typeof shown)[number]) => (
    <ProjectCard key={activity.id} activity={activity} snapshot={snapshot} />
  );

  return (
    <>
      <PageBar title="Projects">
        <input
          placeholder="Search by activity, student or evidence"
          value={query}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
          }}
        />
      </PageBar>
      <Card>
        <h2>All evidence ({allEvidence.length})</h2>
        {allEvidence.map(({ activity, item }) => (
          <Row key={item.id}>
            <span>
              <Tag>{item.kind}</Tag> <b>{item.title}</b>
              <br />
              <Muted>
                Project: {activity.name} &middot; {activity.date} &middot;{" "}
                {formatKilobytes(item.size_bytes)}
              </Muted>
            </span>
            <EvidenceButtons item={item} />
          </Row>
        ))}
        {allEvidence.length === 0 ? <Empty>No evidence uploaded yet.</Empty> : null}
      </Card>
      <Card>
        <h2>Groups</h2>
        <p class="mute">
          Make a group, then choose it on each session below. The star pins a group or session to
          the top.
        </p>
        <span class="acts">
          <input
            placeholder="New group name"
            aria-label="New group name"
            maxLength={60}
            value={groupName}
            onInput={(e) => {
              setGroupName(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void addGroup();
            }}
          />
          <button class="p" disabled={busy} onClick={() => void addGroup()}>
            Add group
          </button>
        </span>
      </Card>

      {pinned.length > 0 ? (
        <section aria-label="Pinned sessions">
          <h2>Pinned sessions</h2>
          {pinned.map(card)}
        </section>
      ) : null}

      {snapshot.groups.map((group) => {
        const all = snapshot.activities.filter((a) => a.group_id === group.id);
        const members = rest.filter((a) => a.group_id === group.id);
        // While searching, a group with nothing to show stays out of the way.
        if (needle && members.length === 0) return null;
        const minutes = all.reduce((sum, a) => sum + a.approved_minutes, 0);
        return (
          <section key={group.id} aria-label={group.name}>
            <div class="head group">
              <PinButton
                pinned={group.pinned}
                name={group.name}
                disabled={busy}
                onToggle={() => void change(() => client.pinGroup(group.id, !group.pinned))}
              />
              <h2>{group.name}</h2>
              <Muted>
                {all.length} {all.length === 1 ? "session" : "sessions"} &middot;{" "}
                {formatHours(minutes)} hours
              </Muted>
              <button
                class="d"
                disabled={busy}
                onClick={() => {
                  if (confirm("Remove this group? Its sessions are kept."))
                    void change(() => client.deleteGroup(group.id));
                }}
              >
                Remove group
              </button>
            </div>
            {members.map(card)}
            {all.length === 0 ? <Empty>No sessions in this group yet.</Empty> : null}
          </section>
        );
      })}

      {loose.length > 0 ? (
        <section aria-label="Not in a group">
          {snapshot.groups.length > 0 ? <h2>Not in a group</h2> : null}
          {loose.map(card)}
        </section>
      ) : null}
      {shown.length === 0 ? <div class="card mute">No projects match.</div> : null}
    </>
  );
}
