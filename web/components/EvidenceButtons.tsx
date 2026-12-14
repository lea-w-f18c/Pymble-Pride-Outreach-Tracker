import type { EvidenceItem } from "../../src/shared/types";
import { openEvidence } from "../lib/actions";
import { client } from "../lib/client";
import { useAction } from "../lib/hooks";
import { reloadData } from "../state/data";
import { isMentor } from "../state/session";
import { Actions } from "./ui";

/** Open (everyone on staff) and Delete (mentors) for one evidence file. */
export function EvidenceButtons({ item }: { item: EvidenceItem }) {
  const { run, busy } = useAction();

  const remove = async () => {
    if (!confirm("Delete this evidence?")) return;
    await run(async () => {
      await client.deleteEvidence(item.id);
      await reloadData();
    });
  };

  return (
    <Actions>
      <button
        class="s"
        disabled={busy}
        onClick={() => void run(() => openEvidence(item.id, item.filename))}
      >
        Open
      </button>
      {isMentor.value ? (
        <button class="d" disabled={busy} onClick={() => void remove()}>
          Delete
        </button>
      ) : null}
    </Actions>
  );
}
