import type { ComponentChildren } from "preact";
import type { PublicActivity, Team } from "../../src/shared/types";
import { teamFullName } from "../lib/format";

interface FieldProps {
  label: string;
  children: ComponentChildren;
}

export const Field = ({ label, children }: FieldProps) => (
  <label>
    {label}
    {children}
  </label>
);

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "password" | "date" | "number";
  maxLength?: number;
  min?: number;
  placeholder?: string;
  autoComplete?: string;
  list?: string;
  onEnter?: () => void;
}

export function TextField({
  label,
  value,
  onChange,
  onEnter,
  type = "text",
  ...input
}: TextFieldProps) {
  return (
    <Field label={label}>
      <input
        {...input}
        // Preact types `type` as a union of per-type attribute sets; every one we allow is valid
        // here. tsc needs the cast; typescript-eslint resolves these types differently.
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
        type={type as "text"}
        value={value}
        onInput={(e) => {
          onChange(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter?.();
        }}
      />
    </Field>
  );
}

export interface Option<V extends string | number> {
  value: V;
  label: string;
}

interface SelectFieldProps<V extends string | number> {
  label: string;
  value: V;
  options: readonly Option<V>[];
  onChange: (value: V) => void;
}

export function SelectField<V extends string | number>({
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<V>) {
  return (
    <Field label={label}>
      <Select value={value} options={options} onChange={onChange} />
    </Field>
  );
}

/** A bare `<select>` for places that lay out their own label. Values keep their number/string type. */
export function Select<V extends string | number>({
  value,
  options,
  onChange,
}: Omit<SelectFieldProps<V>, "label">) {
  return (
    <select
      value={String(value)}
      onChange={(e) => {
        const picked = options.find((o) => String(o.value) === e.currentTarget.value);
        if (picked) onChange(picked.value);
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A tick box with its caption. */
export function CheckBox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ComponentChildren;
}) {
  return (
    <label class="chk">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.currentTarget.checked);
        }}
      />{" "}
      {children}
    </label>
  );
}

interface TeamChecklistProps {
  label: string;
  teams: readonly Team[];
  selected: readonly number[];
  onChange: (ids: number[]) => void;
}

/** One tick box per team; the shared way to choose which teams something counts for. */
export function TeamChecklist({ label, teams, selected, onChange }: TeamChecklistProps) {
  const toggle = (id: number, on: boolean) => {
    onChange(on ? [...selected, id] : selected.filter((x) => x !== id));
  };
  return (
    <>
      <label>{label}</label>
      {teams.map((team) => (
        <CheckBox
          key={team.id}
          checked={selected.includes(team.id)}
          onChange={(on) => {
            toggle(team.id, on);
          }}
        >
          {teamFullName(team)}
        </CheckBox>
      ))}
    </>
  );
}

const HOUR_OPTIONS: Option<number>[] = Array.from({ length: 13 }, (_, i) => ({
  value: i,
  label: String(i),
}));
const MINUTE_STEPS = [0, 15, 30, 45];

interface DurationPickerProps {
  /** Total minutes. */
  minutes: number;
  onChange: (minutes: number) => void;
}

/** Hours and minutes dropdowns that report one number of minutes. */
export function DurationPicker({ minutes, onChange }: DurationPickerProps) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  // A claim saved in another way (say 20 minutes) must still show its own value.
  const minuteOptions = (MINUTE_STEPS.includes(rest) ? MINUTE_STEPS : [...MINUTE_STEPS, rest]).map(
    (m) => ({ value: m, label: String(m) }),
  );
  const hourOptions =
    hours > 12 ? [...HOUR_OPTIONS, { value: hours, label: String(hours) }] : HOUR_OPTIONS;
  return (
    <div class="grid">
      <SelectField
        label="Hours"
        value={hours}
        options={hourOptions}
        onChange={(h) => {
          onChange(h * 60 + rest);
        }}
      />
      <SelectField
        label="Minutes"
        value={rest}
        options={minuteOptions}
        onChange={(m) => {
          onChange(hours * 60 + m);
        }}
      />
    </div>
  );
}

interface ActivitySelectProps {
  activities: readonly PublicActivity[];
  value: number | null;
  onChange: (id: number) => void;
}

/** The "Activity" dropdown students use to say what their hours were for. */
export function ActivitySelect({ activities, value, onChange }: ActivitySelectProps) {
  if (activities.length === 0) {
    return (
      <Field label="Activity">
        <select disabled>
          <option>No activities yet</option>
        </select>
      </Field>
    );
  }
  return (
    <SelectField
      label="Activity"
      value={value ?? activities[0]?.id ?? 0}
      options={activities.map((a) => ({ value: a.id, label: `${a.date}: ${a.name}` }))}
      onChange={onChange}
    />
  );
}
