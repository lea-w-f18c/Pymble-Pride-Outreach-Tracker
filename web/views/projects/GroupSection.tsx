import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { ProjectGroup } from "../../../src/shared/types";
import { DescriptionEditor } from "../../components/DescriptionEditor";
import { PinButton } from "../../components/PinButton";
import { Empty, Muted } from "../../components/ui";
import { client } from "../../lib/client";
import { formatHours } from "../../lib/format";
import { useAction } from "../../lib/hooks";
import { reloadData } from "../../state/data";

interface Props {
  group: ProjectGroup;
  sessionCount: number;
  minutes: number;
  /** Open while a search is running, so matches are visible. */
  forceOpen: boolean;
  children: ComponentChildren;
}

/** A group on the Projects page: name, description and counts; its sessions show when opened. */
export function GroupSection({ group, sessionCount, minutes, forceOpen, children }: Props) {
  const [open, setOpen] = useState(false);
  const { run, busy } = useAction();
  const shown = open || forceOpen;

  const change = (action: () => Promise<unknown>) =>
    run(async () => {
      await action();
      await reloadData();
    });

  return (
    <section aria-label={group.name}>
      <div class="head group">
        <PinButton
          pinned={group.pinned}
          name={group.name}
          disabled={busy}
          onToggle={() => void change(() => client.pinGroup(group.id, !group.pinned))}
        />
        <h2>{group.name}</h2>
        <Muted>
          {sessionCount} {sessionCount === 1 ? "session" : "sessions"} &middot;{" "}
          {formatHours(minutes)} hours
        </Muted>
        <button
          class="s"
          aria-expanded={shown}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {shown ? "Hide sessions" : "Show sessions"}
        </button>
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
      {group.description ? <p>{group.description}</p> : null}
      {shown ? (
        <>
          <div class="card">
            <DescriptionEditor
              label="Group description"
              value={group.description}
              onSave={(text) => change(() => client.describeGroup(group.id, text))}
            />
          </div>
          {children}
          {sessionCount === 0 ? <Empty>No sessions in this group yet.</Empty> : null}
        </>
      ) : null}
    </section>
  );
}
