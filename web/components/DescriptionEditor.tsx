import { useState } from "preact/hooks";
import { Field } from "./form";
import { useAction } from "../lib/hooks";

interface Props {
  label: string;
  value: string;
  onSave: (text: string) => Promise<unknown>;
}

/** A few lines of free text with its own Save button. */
export function DescriptionEditor({ label, value, onSave }: Props) {
  const [text, setText] = useState(value);
  const { run, busy } = useAction();
  return (
    <>
      <Field label={label}>
        <textarea
          rows={3}
          maxLength={500}
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value);
          }}
        />
      </Field>
      <button
        class="s"
        disabled={busy || text === value}
        onClick={() =>
          void run(async () => {
            await onSave(text);
          }, "Description saved")
        }
      >
        Save description
      </button>
    </>
  );
}
