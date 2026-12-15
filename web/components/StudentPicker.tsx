import { useId, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { PublicStudent } from "../../src/shared/types";

const MAX_RESULTS = 8;

/** Names that contain what was typed, with the ones that start with it first. */
export function matchStudents(students: readonly PublicStudent[], query: string): PublicStudent[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return students.slice(0, MAX_RESULTS);
  const starts: PublicStudent[] = [];
  const contains: PublicStudent[] = [];
  for (const student of students) {
    const name = student.name.toLowerCase();
    if (name.startsWith(needle) || name.split(/\s+/).some((word) => word.startsWith(needle))) {
      starts.push(student);
    } else if (name.includes(needle)) {
      contains.push(student);
    }
  }
  return [...starts, ...contains].slice(0, MAX_RESULTS);
}

interface Props {
  label: string;
  students: readonly PublicStudent[];
  /** The chosen member's id, or null until one is picked from the list. */
  value: number | null;
  onChange: (id: number | null) => void;
}

/**
 * A text box that suggests registered members as you type. Only a name picked from the list counts:
 * typing something else leaves nothing chosen, so a claim can only be made for a registered member.
 */
export function StudentPicker({ label, students, value, onChange }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const chosen = students.find((s) => s.id === value) ?? null;

  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const editing = useRef(false);

  // The form clearing the choice (after a claim is sent) also empties the box; editing does not.
  useLayoutEffect(() => {
    if (value !== null) return;
    if (editing.current) editing.current = false;
    else setText("");
  }, [value]);

  // While a member is chosen the box shows their name; otherwise whatever is being typed.
  const shown = chosen ? chosen.name : text;
  const matches = useMemo(() => matchStudents(students, shown), [students, shown]);

  const pick = (student: PublicStudent) => {
    setText(student.name);
    onChange(student.id);
    setOpen(false);
  };

  const onType = (next: string) => {
    setText(next);
    setActive(0);
    setOpen(true);
    if (value !== null) {
      editing.current = true;
      onChange(null);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, matches.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && open) {
      const target = matches[active];
      if (target) {
        event.preventDefault();
        pick(target);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  // Leaving the box with a name typed in full (any capitals) counts as picking it.
  const onBlur = () => {
    setOpen(false);
    if (value === null) {
      const exact = students.find((s) => s.name.toLowerCase() === text.trim().toLowerCase());
      if (exact) pick(exact);
    }
  };

  const nothingFound = open && shown.trim() !== "" && matches.length === 0;

  return (
    <div class="pick">
      <label for={id}>{label}</label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        maxLength={80}
        placeholder="Start typing your name"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-describedby={`${id}-hint`}
        aria-activedescendant={open && matches[active] ? `${id}-${String(matches[active].id)}` : ""}
        value={shown}
        onInput={(e) => {
          onType(e.currentTarget.value);
        }}
        onFocus={() => {
          setOpen(true);
        }}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      />
      {open ? (
        <ul id={listId} role="listbox" aria-label={label}>
          {matches.map((student, i) => (
            <li
              key={student.id}
              id={`${id}-${String(student.id)}`}
              role="option"
              aria-selected={i === active}
              class={i === active ? "on" : ""}
              // mousedown (not click) so the choice lands before the box loses focus
              onMouseDown={(e) => {
                e.preventDefault();
                pick(student);
              }}
            >
              {student.name}
            </li>
          ))}
          {nothingFound ? (
            <li class="none" role="presentation">
              No registered member matches. Ask a mentor to add you.
            </li>
          ) : null}
        </ul>
      ) : null}
      {/* Always shown: a line that appears when the box loses focus would move the buttons below
          just as they are being clicked, and the click would be lost. */}
      <p class="mute" id={`${id}-hint`}>
        Pick your name from the list. If it is not there, ask a mentor to add you.
      </p>
    </div>
  );
}
