import { useState } from "preact/hooks";
import { EvidenceButtons } from "../../components/EvidenceButtons";
import { Card, Empty, Muted, PageBar, Row, Tag } from "../../components/ui";
import { activitySearchText } from "../../lib/derive";
import { formatKilobytes } from "../../lib/format";
import { snapshot as snapshotSignal } from "../../state/data";
import { ProjectCard } from "./ProjectCard";

export function ProjectsView() {
  const snapshot = snapshotSignal.value;
  const [query, setQuery] = useState("");
  if (!snapshot) return null;

  const allEvidence = snapshot.activities.flatMap((activity) =>
    activity.evidence.map((item) => ({ activity, item })),
  );
  const needle = query.toLowerCase();
  const shown = snapshot.activities.filter(
    (a) => !needle || activitySearchText(a).includes(needle),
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
      {shown.map((activity) => (
        <ProjectCard key={activity.id} activity={activity} snapshot={snapshot} />
      ))}
      {shown.length === 0 ? <div class="card mute">No projects match.</div> : null}
    </>
  );
}
