import { useRef, useState } from "preact/hooks";
import { EVIDENCE_KINDS, type EvidenceKind } from "../../../src/shared/constants";
import type { Activity, Snapshot } from "../../../src/shared/types";
import { EvidenceButtons } from "../../components/EvidenceButtons";
import { Field, Select, SelectField, TextField } from "../../components/form";
import { DescriptionEditor } from "../../components/DescriptionEditor";
import { PinButton } from "../../components/PinButton";
import { Card, Muted, Row, StatusTag, Tag } from "../../components/ui";
import { client } from "../../lib/client";
import { minutesByStudent } from "../../lib/derive";
import { shrinkImage } from "../../lib/files";
import { formatHours, formatKilobytes, formatNumber, teamLabels } from "../../lib/format";
import { useAction } from "../../lib/hooks";
import { reloadData } from "../../state/data";
import { flash } from "../../state/toast";

const KIND_OPTIONS = EVIDENCE_KINDS.map((k) => ({ value: k, label: k }));

/** Several files can be picked at once; each is shrunk if it is a photo, then uploaded in turn. */
function UploadForm({ activityId }: { activityId: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<EvidenceKind>("Photo");
  const { run, busy } = useAction();

  const upload = async () => {
    const files = Array.from(input.current?.files ?? []);
    if (files.length === 0) {
      flash("Choose at least one file first.", true);
      return;
    }
    let uploaded = 0;
    const finished = await run(async () => {
      try {
        for (const file of files) {
          const ready = await shrinkImage(file);
          const form = new FormData();
          form.append("file", ready, ready.name);
          form.append("title", files.length === 1 && title.trim() ? title.trim() : file.name);
          form.append("kind", kind);
          await client.uploadEvidence(activityId, form);
          uploaded += 1;
        }
      } finally {
        // Show whatever did get uploaded, even if a later file was refused.
        if (uploaded > 0) await reloadData();
      }
    });
    if (finished) {
      flash(`${String(uploaded)} file${uploaded > 1 ? "s" : ""} uploaded`);
      setTitle("");
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <div class="grid" style={{ marginTop: "10px" }}>
        <Field label="Files (photos, PDF, Word, text; pick several if you like)">
          <input ref={input} type="file" multiple accept="image/*,.pdf,.docx,.txt" />
        </Field>
        <TextField
          label="Title (for a single file)"
          maxLength={120}
          value={title}
          onChange={setTitle}
        />
        <SelectField label="Type" value={kind} options={KIND_OPTIONS} onChange={setKind} />
      </div>
      <button class="p" disabled={busy} onClick={() => void upload()}>
        Upload evidence
      </button>
    </>
  );
}

export function ProjectCard({ activity, snapshot }: { activity: Activity; snapshot: Snapshot }) {
  const students = minutesByStudent(activity);
  const { run, busy } = useAction();

  const organise = (change: { group_id?: number | null; pinned?: boolean; description?: string }) =>
    run(async () => {
      await client.organiseActivity(activity.id, change);
      await reloadData();
    });
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <div class="head">
        <h2 style={{ margin: 0 }}>{activity.name}</h2>
        <PinButton
          pinned={activity.pinned}
          name={activity.name}
          disabled={busy}
          onToggle={() => void organise({ pinned: !activity.pinned })}
        />
        <StatusTag status={activity.status} />
        <button
          class="s"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? "Hide details" : "Details"}
        </button>
      </div>
      <p class="mute">
        {activity.type} &middot; counts for{" "}
        {teamLabels(snapshot.teams, activity.team_ids) || "no team"}
      </p>
      {activity.description ? <p>{activity.description}</p> : null}
      {open ? (
        <>
          <DescriptionEditor
            label="Description"
            value={activity.description}
            onSave={async (text) => {
              await client.organiseActivity(activity.id, { description: text });
              await reloadData();
            }}
          />
          <p class="mute">
            {activity.date} &middot; {formatHours(activity.approved_minutes)} hours &middot;{" "}
            {formatNumber(activity.people_reached)} people reached
          </p>
          <Field label="Group">
            <Select
              value={activity.group_id ?? 0}
              onChange={(id) => void organise({ group_id: id || null })}
              options={[
                { value: 0, label: "Not in a group" },
                ...snapshot.groups.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          </Field>
          <h3>Students</h3>
          <div>
            {students.length > 0 ? (
              students.map(([name, minutes]) => `${name} (${formatHours(minutes)} h)`).join(", ")
            ) : (
              <Muted>None approved yet</Muted>
            )}
          </div>
          <h3>Evidence ({activity.evidence.length})</h3>
          {activity.evidence.map((item) => (
            <Row key={item.id}>
              <span>
                <Tag>{item.kind}</Tag> {item.title}{" "}
                <Muted>{formatKilobytes(item.size_bytes)}</Muted>
              </span>
              <EvidenceButtons item={item} />
            </Row>
          ))}
          {activity.evidence.length === 0 ? <p class="mute">No evidence yet.</p> : null}
          <UploadForm activityId={activity.id} />
        </>
      ) : null}
    </Card>
  );
}
